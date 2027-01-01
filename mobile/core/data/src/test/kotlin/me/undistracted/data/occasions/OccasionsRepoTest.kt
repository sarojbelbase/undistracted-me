package me.undistracted.data.occasions

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.occasions.Occasion
import org.junit.Assert.assertEquals
import org.junit.Test

class OccasionsRepoTest : StoreTestBase() {
    private fun item(id: String, name: String = "Asha", source: String? = null) =
        Occasion(id, name, "birthday", 1, 5, source, JsonObject(emptyMap()))

    @Test
    fun `save then read gives the same days and a day typed by hand is from this phone`() = runBlocking {
        val ws = open()
        val repo = ws.occasions
        repo.save(item("manual_1"))
        now++
        repo.save(item("manual_2", "Ram"))
        assertEquals(listOf("manual_1" to "Asha", "manual_2" to "Ram"), repo.now().map { it.id to it.name })
        val stored = ws.regs.tableNow("bd").getValue("bd/manual_1").value as JsonObject
        assertEquals(JsonPrimitive("manual"), stored["_source"])
        assertEquals(JsonPrimitive(1), stored["month"])
        assertEquals(JsonPrimitive(5), stored["day"])
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.occasions
        repo.save(item("manual_1"))
        ws.edits.edit { put("bd/manual_1", JsonObject((get("bd/manual_1") as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        repo.save(item("manual_1", "Changed"))
        val stored = ws.regs.tableNow("bd").getValue("bd/manual_1").value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive("Changed"), stored["name"])
    }

    @Test
    fun `remove then restore puts it back where it was`() = runBlocking {
        val repo = open().occasions
        for (id in listOf("manual_1", "manual_2", "manual_3")) {
            now++
            repo.save(item(id))
        }
        val removed = repo.remove("manual_2")
        now++
        repo.restore(removed!!)
        assertEquals(listOf("manual_1", "manual_2", "manual_3"), repo.now().map { it.id })
    }
}
