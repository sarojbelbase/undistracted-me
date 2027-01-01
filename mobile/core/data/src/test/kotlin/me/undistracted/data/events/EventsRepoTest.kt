package me.undistracted.data.events

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.model.events.Event
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EventsRepoTest : StoreTestBase() {
    private suspend fun Workspace.stored(id: String) = regs.tableNow("ev").getValue("ev/$id").value as JsonObject

    @Test
    fun `save then read gives the same and the id stays a number after an edit`() = runBlocking {
        val ws = open()
        val repo = EventsRepo.of(ws)
        val added = repo.add("Dentist", now, "2027-01-02", "09:00", "2027-01-02", "09:30")
        assertEquals(added.id, "$now")
        assertEquals(listOf("Dentist"), repo.now().map { it.title })
        ws.edits.edit {
            put("ev/${added.id}", JsonObject((get("ev/${added.id}") as JsonObject) + ("futureField" to JsonPrimitive("kept"))))
        }
        now++
        repo.save(repo.now().single().copy(title = "Doctor"))
        val stored = ws.stored(added.id)
        assertFalse((stored.getValue("id") as JsonPrimitive).isString)
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive("Doctor"), stored["title"])
    }

    @Test
    fun `events added in one millisecond get different ids`() = runBlocking {
        val repo = EventsRepo.of(open())
        val ids = (1..5).map { async { repo.add("e$it", now).id } }.awaitAll()
        assertEquals(5, ids.toSet().size)
        assertEquals(5, repo.now().size)
    }

    @Test
    fun `over midnight, without a time and without an end are stored as they are`() = runBlocking {
        val repo = EventsRepo.of(open())
        val night = repo.add("night", now, "2027-01-01", "23:00", "2027-01-02", "01:00")
        val whole = repo.add("whole", now, "2027-01-03")
        val open = repo.add("open", now, "2027-01-03", "10:00")
        val read = repo.now().map { it.copy(json = JsonObject(emptyMap())) }
        assertEquals(listOf(night, whole, open), read)
    }

    @Test
    fun `nothing is written when nothing changed`() = runBlocking {
        val ws = open()
        val repo = EventsRepo.of(ws)
        repo.add("a", now)
        val before = ws.regs.tableNow("ev")
        now += 1000
        repo.save(repo.now().single())
        assertEquals(before, ws.regs.tableNow("ev"))
    }

    @Test
    fun `remove then restore brings it back in place`() = runBlocking {
        val repo = EventsRepo.of(open())
        val ids = listOf("a", "b", "c").map { now++; repo.add(it, now).id }
        val gone = repo.remove(ids[1])!!
        now++
        repo.restore(gone)
        assertEquals(ids, repo.now().map { it.id })
    }

    @Test
    fun `a Google event never becomes a register`() = runBlocking {
        val ws = open()
        val google = Event.of(JsonObject(mapOf("id" to JsonPrimitive("gcal_x"), "_source" to JsonPrimitive("gcal"))))
        ws.cache.put(GOOGLE_EVENTS, "[${google.json}]", now)
        val repo = EventsRepo.of(ws)
        assertEquals(listOf(google), repo.google.first())
        assertTrue(runCatching { repo.save(google) }.isFailure)
        assertTrue(runCatching { repo.restore(google) }.isFailure)
        assertTrue(ws.regs.tableNow("ev").isEmpty())
    }
}
