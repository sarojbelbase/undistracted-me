package me.undistracted.model.shared

import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SharedTest {
    @Test
    fun defaults() {
        val app = Shared.defaults.app
        assertEquals("Cocoa", app.getValue("accent").jsonPrimitive.content)
        assertEquals("paper", app.getValue("cardStyle").jsonPrimitive.content)
        assertEquals("24h", app.getValue("clockFormat").jsonPrimitive.content)
    }

    @Test
    fun nepaliYears() {
        assertEquals((2000..2190).toList(), Shared.nepaliMonths.keys.sorted())
        assertTrue(Shared.nepaliMonths.values.all { it.size == 12 })
    }

    @Test
    fun counts() {
        assertEquals(13, Shared.accents.size)
        assertEquals(12, Shared.palettes.size)
        assertEquals(17, Shared.feeds.items.size)
        assertEquals(14, Shared.categories.size)
        assertEquals(21, Shared.retro.byType.size)
    }

    @Test
    fun everyFileReads() {
        with(Shared) {
            listOf(
                quotes, facts, greetings, currencies.items, timeZones.items, lookAway, subscriptions,
                sync.lists, profiles.colors, holidays.holidays,
            ).forEach { assertTrue(it.isNotEmpty()) }
            assertEquals("In {mins} min", notices.getValue("events.soon").message)
        }
    }

    @Test
    fun everyLookHasItsTokens() {
        for (style in listOf("paper", "glass", "retro", "solid")) {
            for (dark in listOf(false, true)) {
                for (accent in Shared.accents) {
                    for (palette in Shared.palettes) {
                        val tokens = Shared.tokens(style, dark, accent.name, palette.id)
                        assertTrue(tokens.getValue("--w-ink-1").matches(COLOR))
                        assertTrue(tokens.getValue("--w-accent").matches(COLOR))
                    }
                }
            }
        }
    }

    @Test
    fun otherValuesStayAsWritten() {
        val tokens = Shared.tokens("glass", false, "Cocoa", "nord")
        assertEquals("blur(8px) saturate(140%)", tokens.getValue("--float-blur"))
        assertTrue(tokens.getValue("--w-accent-rgb") == "113,83,68")
        assertEquals("#ff715344", tokens.getValue("--w-accent"))
    }

    private companion object {
        val COLOR = Regex("#[0-9a-f]{8}")
    }
}
