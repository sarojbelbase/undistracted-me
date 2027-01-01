package me.undistracted.data.tasks

import java.io.File
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.sync.Merge
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TasksRepoTest : StoreTestBase() {
    private var seq = 0

    private fun newId() = "id${++seq}"

    @Test
    fun `save then read gives the tasks, the last one changed first`() = runBlocking {
        val repo = open().tasks
        repo.add("  first  ", now, ::newId, notes = " n ", due = "2027-01-05")
        now++
        repo.add("second", now, ::newId)
        assertEquals(listOf("second", "first"), repo.now().map { it.title })
        now++
        repo.toggle("id1", now)
        val first = repo.all.first().first()
        assertEquals("first", first.title)
        assertEquals("n", first.notes)
        assertEquals("2027-01-05", first.due)
        assertEquals(true, first.completed)
        assertNull(repo.add("   ", now, ::newId))
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.tasks
        repo.add("keep", now, ::newId)
        ws.edits.edit { put("tk/id1", JsonObject((get("tk/id1") as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        repo.update("id1", TaskPatch(title = "changed"), now)
        val stored = ws.regs.tableNow("tk/").getValue("tk/id1").value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive("changed"), stored["title"])
        now++
        repo.restore(repo.remove("id1")!!)
        assertEquals(JsonPrimitive("kept"), (ws.regs.tableNow("tk/").getValue("tk/id1").value as JsonObject)["futureField"])
    }

    @Test
    fun `remove then restore puts it back where it was`() = runBlocking {
        val ws = open()
        val repo = ws.tasks
        for (title in listOf("a", "b", "c")) {
            now++
            repo.add(title, now, ::newId)
        }
        val removed = repo.remove("id2")!!
        now++
        repo.restore(removed)
        assertEquals(listOf("c", "b", "a"), repo.now().map { it.title })
        assertEquals(listOf("id3", "id2", "id1"), Merge.orderedIds(ws.regs.tableNow("tk/"), "tk", true))
        val before = edited
        repo.restore(removed)
        assertEquals(before, edited)
    }

    @Test
    fun `nothing is written when nothing changed`() = runBlocking {
        val repo = open().tasks
        repo.add("same", now, ::newId)
        val before = edited
        now++
        repo.update("id1", TaskPatch(), now)
        repo.update("id1", TaskPatch(title = "   ", notes = "ignored"), now)
        repo.toggle("missing", now)
        repo.update("missing", TaskPatch(title = "x"), now)
        assertEquals(before, edited)
        assertNull(repo.now().single().notes)
    }

    @Test
    fun `stored paths and values are those the extension reads`() = runBlocking {
        val fixture = File("../model/src/test/resources/fixtures/tasks.json").readText()
        val cases = Json.parseToJsonElement(fixture).jsonObject.getValue("records").jsonArray
        cases.forEachIndexed { number, case ->
            val ws = open("case$number")
            val repo = ws.tasks
            var added = 0
            val ids = mutableListOf<String>()
            val removed = mutableMapOf<Int, Task>()
            for (op in case.jsonObject.getValue("args").jsonArray[0].jsonArray.map { it.jsonArray }) {
                val verb = op[0].jsonPrimitive.content
                now = op[1].jsonPrimitive.long
                fun index() = op[2].jsonPrimitive.content.toInt()
                fun field(o: JsonObject, k: String) = o[k]?.let { if (it is JsonNull) "" else it.jsonPrimitive.content }
                when (verb) {
                    "add" -> {
                        val extra = op.getOrNull(3) as? JsonObject ?: JsonObject(emptyMap())
                        val task = repo.add(
                            op[2].jsonPrimitive.content,
                            now,
                            { "uuid-${added++}" },
                            field(extra, "notes"),
                            field(extra, "due"),
                        )!!
                        ids += task.id
                    }
                    "update" -> {
                        val patch = op[3].jsonObject
                        repo.update(ids[index()], TaskPatch(field(patch, "title"), field(patch, "notes"), field(patch, "due")), now)
                    }
                    "toggle" -> repo.toggle(ids[index()], now)
                    "remove" -> removed[index()] = repo.remove(ids[index()])!!
                    "restore" -> repo.restore(removed.getValue(index()))
                }
            }
            val out = case.jsonObject.getValue("out").jsonObject
            val regs = ws.regs.tableNow("tk/")
            val live = regs.filter { (path, reg) -> path != "tk/~" && Merge.isLive(path, reg) }
            assertEquals("values of case $number", out.getValue("values"), JsonObject(live.mapValues { it.value.value!! }))
            assertEquals(
                "order of case $number",
                out.getValue("ids"),
                JsonArray(Merge.orderedIds(regs, "tk", true).map(::JsonPrimitive)),
            )
        }
    }
}
