package me.undistracted.data.real

import org.junit.Assert.assertEquals
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.countdown.countdowns
import me.undistracted.model.countdown.Countdown

/** Countdowns and the pin of the countdown face, against the extension. */
class CountdownReal : RealFeature {
    private fun item(id: String, title: String) =
        Countdown(id, title, "2027-02-01", "09:30", "none", "countdown", JsonObject(emptyMap()))

    private suspend fun stored(world: RealWorld) = (world.readJson("countdown_events") as JsonArray)
        .map { (it as JsonObject).getValue("id").let { id -> (id as JsonPrimitive).content } to (it["title"] as JsonPrimitive).content }

    override suspend fun check(world: RealWorld) {
        val repo = world.phone.countdowns

        // The phone adds two; the extension has both in the same order.
        repo.save(item("1", "Exam"))
        repo.save(item("2", "Trip"))
        world.sync()
        assertEquals(listOf("1" to "Exam", "2" to "Trip"), stored(world))

        // The extension changes one; the phone shows it.
        world.writeJson(
            "countdown_events",
            JsonArray(
                listOf(
                    obj("id" to str("1"), "title" to str("Exam day"), "targetDate" to str("2027-02-01"), "targetTime" to str("09:30"), "repeat" to str("none"), "mode" to str("countdown")),
                    obj("id" to str("2"), "title" to str("Trip"), "targetDate" to str("2027-03-01"), "targetTime" to str(""), "repeat" to str("yearly"), "mode" to str("countdown")),
                ),
            ),
        )
        world.sync()
        assertEquals(listOf("1" to "Exam day", "2" to "Trip"), repo.now().map { it.id to it.title })

        // A pin made on the phone is the JSON string the extension reads.
        val pin = obj("type" to str("custom"), "id" to str("2"))
        repo.setPin("countdown", pin)
        world.sync()
        assertEquals(pin, world.readJson("countdown_pinned_countdown"))
        assertEquals(pin, repo.pin("countdown").first())
    }
}
