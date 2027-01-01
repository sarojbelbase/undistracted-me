package me.undistracted.data.countdown

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.countdown.Countdown
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CountdownRepoTest : StoreTestBase() {
    private fun item(id: String, title: String = "t$id") =
        Countdown(id, title, "2027-02-01", "09:30", "none", "countdown", JsonObject(emptyMap()))

    private fun Countdown.shown() = id to title

    @Test
    fun `save then read gives the same countdowns in the order they were added`() = runBlocking {
        val repo = open().countdowns
        repo.save(item("1", "Exam"))
        now++
        repo.save(item("2", "Trip"))
        assertEquals(listOf("1" to "Exam", "2" to "Trip"), repo.now().map { it.shown() })
        assertEquals("2027-02-01" to "09:30", repo.now().first().let { it.targetDate to it.targetTime })
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.countdowns
        repo.save(item("1"))
        ws.edits.edit { put("cd/1", JsonObject((get("cd/1") as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        repo.save(item("1", "Changed"))
        val stored = ws.regs.tableNow("cd").getValue("cd/1").value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive("Changed"), stored["title"])
    }

    @Test
    fun `remove then restore puts it back where it was`() = runBlocking {
        val repo = open().countdowns
        for (id in listOf("1", "2", "3")) {
            now++
            repo.save(item(id))
        }
        val removed = repo.remove("2")
        assertEquals(listOf("1", "3"), repo.now().map { it.id })
        now++
        repo.restore(removed!!)
        assertEquals(listOf("1", "2", "3"), repo.now().map { it.id })
    }

    @Test
    fun `a pin is kept as the JSON string the extension reads`() = runBlocking {
        val ws = open()
        val repo = ws.countdowns
        val pin = JsonObject(mapOf("type" to JsonPrimitive("custom"), "id" to JsonPrimitive("1")))
        repo.setPin("countdown", pin)
        assertEquals(pin, repo.pin("countdown").first())
        assertEquals(JsonPrimitive("""{"type":"custom","id":"1"}"""), ws.regs.tableNow("k/").getValue("k/countdown_pinned_countdown").value)
        repo.setPin("countdown", null)
        assertNull(repo.pin("countdown").first())
    }
}
