package me.undistracted.data.notes

import java.io.File
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.data.real.NotesReal
import me.undistracted.data.real.RealWorld
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.model.notes.Note
import me.undistracted.model.notes.toggleCheck
import me.undistracted.sync.Merge
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NoteRepoTest : StoreTestBase() {
    private suspend fun stored(ws: Workspace, id: String) = ws.regs.tableNow("n/").getValue("n/notes/$id").value as JsonObject

    private suspend fun texts(repo: NoteRepo) = repo.now().map { it.text }

    @Test
    fun `save then read gives the notes, the oldest first`() = runBlocking {
        val repo = open().notes("notes")
        repo.save("a", "first", null)
        now++
        repo.save("b", "second\n- [ ] x  ", null)
        assertEquals(listOf("first", "second\n- [ ] x  "), texts(repo))
        assertEquals(now, repo.all.first()[1].updatedAt)
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.notes("notes")
        val base = repo.save("a", "keep", null).base
        ws.edits.edit {
            val old = get("n/notes/a") as JsonObject
            put("n/notes/a", JsonObject(old + ("futureField" to JsonPrimitive("kept")) + ("text" to JsonPrimitive("keep!"))))
        }
        now++
        repo.save("a", "keep!!", repo.registerNow("a"))
        assertEquals(JsonPrimitive("kept"), stored(ws, "a")["futureField"])
        now++
        repo.restore(repo.remove("a")!!)
        assertEquals(JsonPrimitive("kept"), stored(ws, "a")["futureField"])
        assertNotNull(base)
    }

    @Test
    fun `nothing is written when nothing was typed`() = runBlocking {
        val ws = open()
        val repo = ws.notes("notes")
        assertEquals(SaveResult.Saved(null), repo.save("blank", "  \n ", null))
        assertNull(repo.registerNow("blank"))
        val base = repo.save("a", "same", null).base
        val before = edited
        now++
        assertEquals(SaveResult.Saved(base), repo.save("a", "same", base))
        assertEquals(before, edited)

        // Opened and closed while the note changed elsewhere: the new text stays.
        repo.save("a", "newer", base)
        val since = edited
        repo.save("a", "same", base)
        assertEquals(since, edited)
        assertEquals(listOf("newer"), texts(repo))
    }

    @Test
    fun `updatedAt only changes with the text`() = runBlocking {
        val repo = open().notes("notes")
        val first = now
        val base = repo.save("a", "one", null).base
        now += 10
        repo.save("a", "one", null)
        repo.save("a", "one", base)
        assertEquals(first, repo.now().single().updatedAt)
        repo.save("a", "two", base)
        assertEquals(now, repo.now().single().updatedAt)
    }

    @Test
    fun `a saved note keeps its place`() = runBlocking {
        val repo = open().notes("notes")
        val bases = listOf("a", "b", "c").associateWith { now++; repo.save(it, it, null).base }
        now++
        repo.save("a", "a changed", bases["a"])
        assertEquals(listOf("a changed", "b", "c"), texts(repo))
    }

    @Test
    fun `remove then restore puts it back where it was`() = runBlocking {
        val repo = open().notes("notes")
        for (id in listOf("a", "b", "c")) {
            now++
            repo.save(id, id, null)
        }
        val gone = repo.remove("b")!!
        assertEquals(listOf("a", "c"), texts(repo))
        now++
        repo.restore(gone)
        assertEquals(listOf("a", "b", "c"), texts(repo))
    }

    @Test
    fun `a box ticked on the widget while the editor is open keeps both texts`() = runBlocking {
        val repo = open().notes("notes")
        val base = repo.save("a", "- [ ] milk\n- [ ] bread", null).base
        now++
        repo.save("a", toggleCheck("- [ ] milk\n- [ ] bread", 0), base)
        now++
        val result = repo.save("a", "- [ ] milk\n- [ ] bread\neggs", base) as SaveResult.CopyMade
        assertEquals(listOf("- [ ] milk\n- [ ] bread\neggs", "- [x] milk\n- [ ] bread"), texts(repo))
        assertEquals(result.id, repo.now()[1].id)

        // The next save builds on the new register and makes no second copy.
        now++
        assertTrue(repo.save("a", "done", result.base) is SaveResult.Saved)
        assertEquals(listOf("done", "- [x] milk\n- [ ] bread"), texts(repo))
    }

    @Test
    fun `a draft of a note that was removed brings it back, an emptied one does not`() = runBlocking {
        val repo = open().notes("notes")
        val a = repo.save("a", "one", null).base
        val b = repo.save("b", "two", null).base
        repo.remove("a")
        repo.remove("b")
        now++
        repo.save("a", "one more", a)
        repo.save("b", "", b)
        assertEquals(listOf("one more"), texts(repo))
    }

    @Test
    fun `stored paths and values are those the extension reads`() = runBlocking {
        val fixture = File("../model/src/test/resources/fixtures/notes.json").readText()
        val cases = Json.parseToJsonElement(fixture).jsonObject.getValue("records").jsonArray
        cases.forEachIndexed { number, case ->
            val ws = open("case$number")
            val removed = mutableMapOf<String, Note>()
            for (op in case.jsonObject.getValue("args").jsonArray[0].jsonArray.map { it.jsonArray }) {
                val verb = op[0].jsonPrimitive.content
                now = op[1].jsonPrimitive.long
                val repo = ws.notes(op[2].jsonPrimitive.content)
                val id = op[3].jsonPrimitive.content
                when (verb) {
                    "save" -> repo.save(id, op[4].jsonPrimitive.content, repo.registerNow(id))
                    "remove" -> removed[id] = repo.remove(id)!!
                    "restore" -> repo.restore(removed.getValue(id))
                }
            }
            val out = case.jsonObject.getValue("out").jsonObject
            val regs = ws.regs.tableNow("n/")
            val live = regs.filter { (path, reg) -> !path.endsWith("/~") && Merge.isLive(path, reg) }
            // A note that was never more than blank has no register.
            val wanted = out.getValue("values").jsonObject.filter { (path, value) ->
                path in regs || value.jsonObject.getValue("text").jsonPrimitive.content.isNotBlank()
            }
            assertEquals("values of case $number", JsonObject(wanted), JsonObject(live.mapValues { it.value.value!! }))
            for ((at, ids) in out.getValue("ids").jsonObject) {
                assertEquals(
                    "order of case $number",
                    JsonArray(ids.jsonArray.filter { "$at/${it.jsonPrimitive.content}" in regs }),
                    JsonArray(Merge.orderedIds(regs, at, false).map(::JsonPrimitive)),
                )
            }
        }
    }

    @Test
    fun `a draft keeps both texts on the extension too`() = runBlocking {
        RealWorld(open()) { ++now }.use {
            it.start()
            NotesReal().check(it)
        }
    }
}
