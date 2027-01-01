package me.undistracted.data.real

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.events.EventsRepo
import org.junit.Assert.assertEquals

class EventsReal : RealFeature {
    override suspend fun check(world: RealWorld) {
        val repo = EventsRepo.of(world.phone)
        suspend fun there() = (world.readJson("widget_events") as JsonArray).map { it as JsonObject }

        val first = repo.add("Dentist", 1_800_000_000_000, "2027-01-02", "09:00")
        repo.add("Lunch", 1_800_000_000_001, "2027-01-03")
        world.sync()
        assertEquals(
            obj(
                "id" to JsonPrimitive(1_800_000_000_000), "title" to str("Dentist"), "startDate" to str("2027-01-02"),
                "startTime" to str("09:00"), "endDate" to str(""), "endTime" to str(""),
            ),
            there().first(),
        )

        // Added and edited in the extension, with a field the phone does not know.
        val added = obj("id" to JsonPrimitive(1_800_000_000_002), "title" to str("There"), "futureField" to str("kept"))
        world.writeJson("widget_events", JsonArray(there() + added))
        world.sync()
        repo.save(repo.now().last().copy(title = "Here"))
        repo.remove(first.id)
        world.sync()
        assertEquals(listOf(str("Lunch"), str("Here")), there().map { it["title"] })
        assertEquals(str("kept"), there().last()["futureField"])
        assertEquals(JsonPrimitive(1_800_000_000_002), there().last()["id"])
    }
}
