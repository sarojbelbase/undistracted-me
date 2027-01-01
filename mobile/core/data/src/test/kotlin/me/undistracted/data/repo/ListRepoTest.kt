package me.undistracted.data.repo

import app.cash.turbine.test
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.sync.Paths
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ListRepoTest : StoreTestBase() {
    private fun Workspace.list(at: String, newestFirst: Boolean) = ListRepo(this, at, ItemCodecForTests, newestFirst)

    private suspend fun ListRepo<Item>.add(vararg ids: String) = ids.forEach {
        now++
        save(Item(it, "t$it"))
    }

    private suspend fun ListRepo<Item>.ids() = now().map { it.id }

    @Test
    fun `a plain list adds at the end and a newest first list at the front`() = runBlocking {
        val ws = open()
        val plain = ws.list("rt", false).apply { add("1", "2", "3") }
        val newest = ws.list("tk", true).apply { add("1", "2", "3") }
        assertEquals(listOf("1", "2", "3"), plain.ids())
        assertEquals(listOf("3", "2", "1"), newest.ids())
        assertEquals(newest.now(), newest.all.first())
    }

    @Test
    fun `saving again keeps the place and the fields it does not know`() = runBlocking {
        val ws = open()
        val repo = ws.list("rt", false).apply { add("1", "2") }
        now++
        ws.edits.edit {
            put("rt/2", JsonObject((get("rt/2") as JsonObject) + ("zz" to JsonPrimitive("kept"))))
        }
        // No order is stored yet, and a newer stamp alone would move the item to the end.
        now++
        repo.save(Item("1", "changed"))
        assertEquals(listOf(Item("1", "changed"), Item("2", "t2")), repo.now())
        now++
        repo.save(Item("2", "changed too"))
        assertEquals(listOf("1", "2"), repo.ids())
        val stored = ws.regs.tableNow("rt").getValue("rt/2").value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["zz"])
        assertEquals(JsonPrimitive(2L), stored["id"])
    }

    @Test
    fun `ids are encoded in paths and lists do not mix`() = runBlocking {
        val ws = open()
        val mine = ws.list(Paths.of("x", "expense"), true).apply { add("a b/c") }
        val other = ws.list(Paths.of("x", "expense_1_abcd"), true).apply { add("9") }
        assertEquals(listOf("a b/c"), mine.ids())
        assertEquals(listOf("9"), other.ids())
        assertTrue("x/expense/a%20b%2Fc" in ws.regs.tableNow("x"))
    }

    @Test
    fun `restore after remove puts it back where it was with all it had`() = runBlocking {
        for (newestFirst in listOf(false, true)) {
            val ws = open("p$newestFirst")
            val repo = ws.list("tk", newestFirst).apply { add("1", "2", "3", "4") }
            ws.edits.edit {
                put("tk/2", JsonObject((get("tk/2") as JsonObject) + ("zz" to JsonPrimitive("kept"))))
            }
            val before = repo.ids()
            now++
            assertEquals(Item("2", "t2"), repo.remove("2"))
            assertEquals(before - "2", repo.ids())
            now++
            repo.restore(Item("2", "t2"))
            assertEquals(before, repo.ids())
            val stored = ws.regs.tableNow("tk").getValue("tk/2").value as JsonObject
            assertEquals(JsonPrimitive("kept"), stored["zz"])
        }
    }

    @Test
    fun `restore keeps the place after the list was arranged meanwhile`() = runBlocking {
        val ws = open()
        val repo = ws.list("rt", false).apply { add("1", "2", "3") }
        repo.remove("2")
        now++
        ws.edits.edit { arrange("rt", listOf("3", "1")) }
        now++
        repo.restore(Item("2", "t2"))
        assertEquals(listOf("3", "1", "2"), repo.ids())
    }

    @Test
    fun `removing what is not there gives nothing and writes nothing`() = runBlocking {
        val ws = open()
        assertNull(ws.list("tk", true).remove("nope"))
        assertEquals(0, ws.regs.tableNow("tk").size)
    }

    @Test
    fun `the flow says nothing when another list changes`() = runBlocking {
        val ws = open()
        val repo = ws.list("tk", true)
        repo.all.test {
            assertEquals(emptyList<Item>(), awaitItem())
            ws.list("rt", false).add("1")
            repo.add("2")
            assertEquals(listOf(Item("2", "t2")), awaitItem())
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test
    fun `with 1000 items one is saved in under 50 ms`() = runBlocking {
        val ws = open()
        val repo = ws.list("tk", true)
        ws.edits.edit {
            for (n in 1..1000) put("tk/$n", ItemCodecForTests.write(Item("$n", "t$n"), null))
            arrange("tk", (1..1000).map { "$it" })
        }
        repeat(5) { repo.save(Item("500", "warm $it")) }
        val times = (1..9).map {
            now++
            val from = System.nanoTime()
            repo.save(Item("500", "changed $it"))
            (System.nanoTime() - from) / 1_000_000
        }.sorted()
        assertTrue("took $times ms", times[times.size / 2] < 50)
        assertEquals(1000, repo.now().size)
        val order = ws.regs.tableNow("tk").getValue("tk/~").value as JsonArray
        assertEquals(1000, order.size)
    }
}
