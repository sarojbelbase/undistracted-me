package me.undistracted.model.tasks

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Test

/** The functions of the Tasks JS, on the cases made by mobile/tools/fixtures/tasks.mjs. */
class TasksFixtureTest {
    private fun run(name: String, port: (Fixtures.Case) -> JsonElement) = Fixtures.run("tasks", name, port)

    private fun optStr(c: Fixtures.Case, i: Int): String? = (c.args.getOrNull(i) as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun tasks(e: JsonElement) = e.jsonArray.map { Task.read(it.jsonObject)!! }

    private fun json(list: List<Task>) = JsonArray(list.map { it.toJson() })

    private fun strings(list: List<String>) = JsonArray(list.map(::JsonPrimitive))

    private fun label(l: DueLabel?): JsonElement =
        l?.let { JsonObject(mapOf("text" to JsonPrimitive(it.text), "tone" to JsonPrimitive(it.tone))) } ?: JsonNull

    private fun sent(method: String, path: String, body: JsonObject) =
        JsonObject(mapOf("method" to JsonPrimitive(method), "path" to JsonPrimitive(path), "body" to body))

    @Test
    fun createLocalTask() = run("createLocalTask") { c ->
        createLocalTask(optStr(c, 0), c.now) { optStr(c, 1)!! }.toJson()
    }

    @Test
    fun isLocalTask() = run("isLocalTask") { c ->
        JsonPrimitive(isLocalTask((c.args[0] as? JsonObject)?.let(Task::read)))
    }

    @Test
    fun lists() {
        run("sortLocalTasks") { c -> json(sortLocalTasks(tasks(c.args[0]))) }
        run("partitionTasks") { c ->
            val p = partitionTasks(tasks(c.args[0]))
            JsonObject(mapOf("pending" to json(p.pending), "completed" to json(p.completed)))
        }
        run("pendingCount") { c -> JsonPrimitive(pendingCount(tasks(c.args[0]))) }
        run("searchTasks") { c -> json(searchTasks(tasks(c.args[0]), optStr(c, 1))) }
    }

    @Test
    fun due() {
        run("dueLabel") { c -> label(dueLabel(optStr(c, 0), c.now, c.zone)) }
        run("dueDetail") { c -> label(dueDetail(optStr(c, 0), c.now, c.zone)) }
        run("dueToRfc3339") { c -> JsonPrimitive(dueToRfc3339(optStr(c, 0))) }
    }

    @Test
    fun normalizeTask() = run("normalizeTask") { c ->
        normalizeTask(c.args[0].jsonObject, optStr(c, 1)!!)!!.toJson()
    }

    @Test
    fun loadGoogleTasks() = run("loadGoogleTasks") { c ->
        val lists = (c.args[0] as? JsonArray)?.map { it.jsonPrimitive.content }
        val answers = c.args[1].jsonObject
        val ids = lists?.takeIf { it.isNotEmpty() } ?: listOf("@default")
        val loaded = gatherGoogleTasks(
            lists != null,
            ids.map { id -> id to (answers[id] as? JsonArray)?.map { normalizeTask(it.jsonObject, id)!! } },
        )
        JsonObject(
            mapOf(
                "list" to json(loaded.list),
                "missing" to strings(loaded.missing),
                "complete" to JsonPrimitive(loaded.complete),
            ),
        )
    }

    @Test
    fun requests() {
        run("addRequest") { c ->
            val extra = c.args[1].jsonObject
            fun field(k: String) = (extra[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
            sent("POST", "/lists/@default/tasks", addBody(optStr(c, 0)!!, field("notes"), field("due")))
        }
        run("completeRequest") { c ->
            sent("PATCH", "/lists/${optStr(c, 2)}/tasks/${optStr(c, 0)}", completeBody(c.args[1].jsonPrimitive.boolean, c.now))
        }
    }
}
