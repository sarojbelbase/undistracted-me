package me.undistracted.data.real

import org.junit.Assert.assertEquals
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.model.subscriptions.Subscription

/** Subscriptions and the monthly total preference, against the extension. */
class SubscriptionsReal : RealFeature {
    private fun item(id: String, name: String) = Subscription(
        id = id,
        presetId = null,
        name = name,
        amount = 9.5,
        currency = "USD",
        cycle = "monthly",
        startDate = "2026-01-31",
        paused = false,
        json = JsonObject(emptyMap()),
    )

    private suspend fun stored(world: RealWorld) = (world.read("subscriptions:items") as JsonArray)
        .map { (it as JsonObject).getValue("id").let { id -> (id as JsonPrimitive).content } to (it["name"] as JsonPrimitive).content }

    override suspend fun check(world: RealWorld) {
        val repo = world.phone.subscriptions

        repo.save(item("a", "Streams"))
        repo.save(item("b", "Cloud"))
        world.sync()
        assertEquals(listOf("a" to "Streams", "b" to "Cloud"), stored(world))

        // The extension pauses one; the phone shows it paused. Its amount stays a number.
        world.write(
            "subscriptions:items",
            JsonArray(
                listOf(
                    obj("id" to str("a"), "presetId" to JsonNull, "name" to str("Streams"), "amount" to JsonPrimitive(9.5), "currency" to str("USD"), "cycle" to str("monthly"), "startDate" to str("2026-01-31"), "paused" to JsonPrimitive(true)),
                    obj("id" to str("b"), "presetId" to JsonNull, "name" to str("Cloud"), "amount" to JsonPrimitive(9.5), "currency" to str("USD"), "cycle" to str("monthly"), "startDate" to str("2026-01-31"), "paused" to JsonPrimitive(false)),
                ),
            ),
        )
        world.sync()
        assertEquals(listOf(true, false), repo.now().map { it.paused })

        // The total per month is turned off on the phone and the extension reads it.
        repo.setShowMonthlyTotal(false)
        world.sync()
        assertEquals(false, repo.showMonthlyTotal().first())
        assertEquals(JsonPrimitive(false), (world.read("subscriptions:meta") as JsonObject)["prefs"]?.let { (it as JsonObject)["showMonthlyTotal"] })
    }
}
