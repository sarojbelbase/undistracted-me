package me.undistracted.data.repo

import app.cash.turbine.test
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.data.store.text
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class SettingsRepoTest : StoreTestBase() {
    private val asText = { e: JsonElement? -> (e as? JsonPrimitive)?.content }
    private val asObject = { e: JsonElement? -> e as JsonObject }

    private suspend fun Workspace.paths(table: String) = regs.tableNow(table).keys.sorted()

    private fun bool(value: Boolean) = JsonPrimitive(value)

    @Test
    fun `a default is filled in and setting it writes nothing`() = runBlocking {
        val ws = open()
        assertEquals("Cocoa", ws.settings.app("accent", asText).first())
        assertNull(ws.settings.app("zzNew", asText).first())
        ws.settings.setApp("accent", text("Cocoa"))
        assertEquals(emptyList<String>(), ws.paths("s"))
        ws.settings.setApp("accent", text("Rose"))
        assertEquals("Rose", ws.settings.app("accent", asText).first())
        // Back to the default is a choice now that there is a register.
        now++
        ws.settings.setApp("accent", text("Cocoa"))
        assertEquals("Cocoa", ws.settings.app("accent", asText).first())
        assertEquals(listOf("s/accent"), ws.paths("s"))
    }

    @Test
    fun `a nested setting has one register per part`() = runBlocking {
        val ws = open()
        val panels = ws.settings.app("focusPanels", asObject).first()
        ws.settings.setApp("focusPanels", JsonObject(panels + ("stock" to bool(false))))
        assertEquals(listOf("s/focusPanels/stock"), ws.paths("s"))
        assertEquals(JsonObject(panels + ("stock" to bool(false))), ws.settings.app("focusPanels", asObject).first())

        // Notification types are on until turned off.
        val types = ws.settings.app("notificationTypes", asObject).first()
        assertEquals(bool(true), types["events"])
        ws.settings.setApp("notificationTypes", JsonObject(types + ("events" to bool(false))))
        assertEquals(listOf("s/focusPanels/stock", "s/notificationTypes/events"), ws.paths("s"))
    }

    @Test
    fun `a notch option that is taken out is removed`() = runBlocking {
        val ws = open()
        val clock = JsonObject(mapOf("size" to text("big")))
        ws.settings.setApp("notchOptions", JsonObject(mapOf("date" to clock, "tasks" to clock)))
        now++
        ws.settings.setApp("notchOptions", JsonObject(mapOf("tasks" to clock)))
        assertEquals(setOf("tasks"), ws.settings.app("notchOptions", asObject).first().keys)
    }

    @Test
    fun `a setting of one device cannot be written`() {
        val ws = open()
        assertThrows(IllegalArgumentException::class.java) {
            runBlocking { ws.settings.setApp("quiet", bool(true)) }
        }
        assertThrows(IllegalArgumentException::class.java) {
            runBlocking { ws.settings.setWidget("notes", "idx", JsonPrimitive(1)) }
        }
    }

    @Test
    fun `widget settings have the defaults of their type`() = runBlocking {
        val ws = open()
        val id = "expense_1800000000000_ab12"
        val first = ws.settings.widget(id).first()
        assertEquals(text("USD"), first["currency"])
        ws.settings.setWidget(id, "currency", text("USD"))
        assertEquals(emptyList<String>(), ws.paths("ws"))
        ws.settings.setWidget(id, "currency", text("NPR"))
        assertEquals(JsonObject(first + ("currency" to text("NPR"))), ws.settings.widget(id).first())
        assertEquals(listOf("ws/$id/currency"), ws.paths("ws"))
        assertEquals(text("USD"), ws.settings.widget("expense").first()["currency"])
    }

    @Test
    fun `setting flows send nothing when another setting changes`() = runBlocking {
        val ws = open()
        ws.settings.app("accent", asText).test {
            assertEquals("Cocoa", awaitItem())
            ws.settings.setApp("mode", text("dark"))
            ws.settings.setApp("accent", text("Rose"))
            assertEquals("Rose", awaitItem())
            cancelAndIgnoreRemainingEvents()
        }
        ws.settings.widget("expense").test {
            awaitItem()
            ws.settings.setWidget("expense_2_abcd", "currency", text("EUR"))
            ws.settings.setWidget("expense", "currency", text("NPR"))
            assertEquals(text("NPR"), awaitItem()["currency"])
            cancelAndIgnoreRemainingEvents()
        }
    }
}
