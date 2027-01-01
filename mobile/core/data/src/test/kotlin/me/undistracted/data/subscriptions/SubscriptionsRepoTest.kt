package me.undistracted.data.subscriptions

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.subscriptions.Subscription
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SubscriptionsRepoTest : StoreTestBase() {
    private fun item(id: String, paused: Boolean = false) = Subscription(
        id = id,
        presetId = "netflix",
        name = "Netflix",
        amount = 9.99,
        currency = "USD",
        cycle = "monthly",
        startDate = "2026-01-31",
        paused = paused,
        json = JsonObject(emptyMap()),
    )

    @Test
    fun `save then read gives the same subscriptions and the amount stays a number`() = runBlocking {
        val ws = open()
        val repo = ws.subscriptions
        repo.save(item("a"))
        now++
        repo.save(item("b", paused = true))
        assertEquals(listOf("a" to false, "b" to true), repo.now().map { it.id to it.paused })
        val stored = ws.regs.tableNow("sb").getValue("sb/a").value as JsonObject
        assertEquals(JsonPrimitive(9.99), stored["amount"])
        assertEquals(JsonPrimitive("netflix"), stored["presetId"])
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val repo = ws.subscriptions
        repo.save(item("a"))
        ws.edits.edit { put("sb/a", JsonObject((get("sb/a") as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        repo.save(item("a").copy(name = "Changed"))
        val stored = ws.regs.tableNow("sb").getValue("sb/a").value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive("Changed"), stored["name"])
    }

    @Test
    fun `the total per month is shown until it is turned off`() = runBlocking {
        val repo = open().subscriptions
        assertTrue(repo.showMonthlyTotal().first())
        repo.setShowMonthlyTotal(false)
        assertEquals(false, repo.showMonthlyTotal().first())
    }
}
