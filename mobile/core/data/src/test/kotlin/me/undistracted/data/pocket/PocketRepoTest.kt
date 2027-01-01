package me.undistracted.data.pocket

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.pocket.MAX_TEXT_LENGTH
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PocketRepoTest : StoreTestBase() {
    private var seq = 0

    private fun newId() = "id${++seq}"

    private val day = 86_400_000L

    private fun folder(id: String, name: String) =
        PocketFolder(id, name, "blue", 0, now, now, null, JsonObject(emptyMap()))

    @Test
    fun `save then read gives the items newest first`() = runBlocking {
        val repo = open().pocket
        repo.saveText("first", now, ::newId)
        now++
        repo.saveText("second", now, ::newId)
        assertEquals(listOf("second", "first"), repo.liveNow().map { it.text })
    }

    @Test
    fun `the same text saved again moves to the top and is not saved twice`() = runBlocking {
        val repo = open().pocket
        repo.saveText("Hello", now, ::newId)
        now++
        repo.saveText("Other", now, ::newId)
        now++
        val again = repo.saveText("  Hello  ", now, ::newId)!!
        assertEquals("duplicate", again.status)
        assertEquals(listOf("Hello", "Other"), repo.liveNow().map { it.text })
        assertEquals(now, repo.liveNow().first().updatedAt)
    }

    @Test
    fun `with skipDuplicates off the same text is saved again`() = runBlocking {
        val repo = open().pocket
        repo.saveText("Hello", now, ::newId)
        now++
        assertEquals("added", repo.saveText("Hello", now, ::newId, skipDuplicates = false)!!.status)
        assertEquals(2, repo.liveNow().size)
    }

    @Test
    fun `a deleted item is not a duplicate`() = runBlocking {
        val repo = open().pocket
        val first = repo.saveText("Hello", now, ::newId)!!.item
        now++
        repo.delete(first.id)
        now++
        assertEquals("added", repo.saveText("Hello", now, ::newId)!!.status)
    }

    @Test
    fun `a text of more than 20,000 characters is kept to 20,000`() = runBlocking {
        val repo = open().pocket
        val saved = repo.saveText("a".repeat(MAX_TEXT_LENGTH + 5), now, ::newId)!!
        assertTrue(saved.truncated)
        assertEquals(MAX_TEXT_LENGTH, saved.item.text.length)
    }

    @Test
    fun `an empty text saves nothing`() = runBlocking {
        val repo = open().pocket
        assertNull(repo.saveText("  \n\n  ", now, ::newId))
        assertTrue(repo.liveNow().isEmpty())
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.pocket
        val id = repo.saveText("keep me", now, ::newId)!!.item.id
        val path = Paths.of("pi", id)
        ws.edits.edit { put(path, JsonObject((get(path) as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        repo.delete(id)
        val stored = ws.regs.tableNow("pi/").getValue(path).value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive(now), stored["deletedAt"])
    }

    @Test
    fun `delete keeps the register and hides the item, restore brings it back`() = runBlocking {
        val ws = open()
        val repo = ws.pocket
        val item = repo.saveText("gone soon", now, ::newId)!!.item
        now++
        repo.delete(item.id)
        assertTrue(repo.liveNow().isEmpty())
        assertTrue(ws.regs.tableNow("pi/").containsKey(Paths.of("pi", item.id)))
        now++
        repo.restore(item.id)
        assertEquals(listOf("gone soon"), repo.liveNow().map { it.text })
    }

    @Test
    fun `deleting a folder keeps its items and takes the folder out of them`() = runBlocking {
        val repo = open().pocket
        repo.saveFolder(folder("f1", "Reading"))
        now++
        val item = repo.saveText("page text", now, ::newId, folderId = "f1")!!.item
        now++
        repo.deleteFolder("f1")
        assertTrue(repo.folders.first().isEmpty())
        val kept = repo.liveNow().single()
        assertEquals(item.id, kept.id)
        assertTrue(kept.folderIds.isEmpty())
    }

    @Test
    fun `tombstones go after 30 days`() = runBlocking {
        val ws = open()
        val repo = ws.pocket
        val item = repo.saveText("old", now, ::newId)!!.item
        repo.delete(item.id)
        val path = Paths.of("pi", item.id)
        suspend fun stillThere() = Merge.isLive(path, ws.regs.tableNow("pi/")[path])
        now += 29 * day
        repo.purgeTombstones(now)
        assertTrue(stillThere())
        now += 2 * day
        repo.purgeTombstones(now)
        assertFalse(stillThere())
    }

    @Test
    fun `a preference is kept as its own key and read back`() = runBlocking {
        val ws = open()
        val repo = ws.pocket
        assertNull(repo.pref("groupBy").first())
        repo.setPref("groupBy", JsonPrimitive("website"))
        assertEquals(JsonPrimitive("website"), repo.pref("groupBy").first())
        assertEquals(JsonPrimitive("website"), ws.regs.tableNow("pm/").getValue("pm/groupBy").value)
    }

    @Test
    fun `a type picked by hand is marked and moving alone is not`() = runBlocking {
        val ws = open()
        val repo = ws.pocket
        val id = repo.saveText("Hello", now, ::newId)!!.item.id
        suspend fun locked() = (ws.regs.tableNow("pi/").getValue("pi/$id").value as JsonObject)["kindLocked"]
        now++
        repo.change(id, "sentence", listOf("f1"), now)
        assertNull(locked())
        assertEquals(listOf("f1"), repo.liveNow().single().folderIds)
        now++
        repo.change(id, "paragraph", listOf("f1"), now)
        assertEquals(JsonPrimitive(true), locked())
        assertEquals("paragraph", repo.liveNow().single().kind)
    }

    @Test
    fun `many go and come back together and a snapshot keeps the deleted`() = runBlocking {
        val repo = open().pocket
        val ids = listOf("one", "two").map { repo.saveText(it, now, ::newId)!!.item.id }
        now++
        repo.deleteAll(ids)
        assertTrue(repo.liveNow().isEmpty())
        assertEquals(2, repo.snapshot().items.size)
        repo.restoreAll(ids)
        assertEquals(2, repo.liveNow().size)
        repo.write(repo.snapshot().copy(items = emptyList()))
        assertEquals(2, repo.liveNow().size)
    }
}
