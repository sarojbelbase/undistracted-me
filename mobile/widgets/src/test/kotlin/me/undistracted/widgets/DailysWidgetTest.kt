package me.undistracted.widgets

import androidx.compose.ui.test.hasText
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.BindingRow
import me.undistracted.widgets.core.AUTO
import me.undistracted.widgets.dailys.NextRead
import me.undistracted.model.shared.Shared
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.dailys.DailysWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class DailysWidgetTest : SettingsTest() {
    private val zone = ZoneId.of("UTC")
    private val at = Instant.parse("2027-01-01T23:59:00Z").toEpochMilli()
    private val day = Math.floorDiv(at, 86_400_000L)

    private fun key(step: Int? = null) = WidgetKey(
        "dailys", "home", "dailys",
        JsonObject(step?.let { mapOf("step" to JsonPrimitive(it)) } ?: emptyMap()),
    )

    private fun data(key: WidgetKey = key(), now: Long = at) = runBlocking { DailysWidget.data(ws, key, now, zone) }

    private fun quote(at: Long) = Shared.quotes[(at % Shared.quotes.size).toInt()].text

    private fun mode(mode: String) = runBlocking { ws.settings.setWidget("dailys", "mode", JsonPrimitive(mode)) }

    @Test
    fun pictures() = WidgetShots.sheet(DailysWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(DailysWidget)

    @Test
    fun theDayTurnsAtUtcMidnight() {
        assertEquals(quote(day), data().text)
        val midnight = Instant.parse("2027-01-02T00:00:00Z").toEpochMilli()
        assertEquals(midnight, runBlocking { DailysWidget.nextChange(ws, key(), at, ZoneId.of("Asia/Kathmandu")) })
        assertEquals(quote(day + 1), data(now = midnight).text)
    }

    @Test
    fun theStepOfATapShowsTheNextOne() {
        assertEquals(quote(day + 2), data(key(2)).text)
        assertTrue(data(key(1)).shortText != data(key(2)).shortText)
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun aTapKeepsOnlyTheStepAndOnThisPhone() {
        bindings.put(BindingRow(7, "dailys", "home", "dailys", AUTO.toString()))
        val real = pusher()
        runBlocking {
            repeat(2) { NextRead().next(real, 7) }
            assertEquals("""{"step":2}""", real.binding(7)!!.local)
        }
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun factsAndJokes() {
        mode("fact")
        assertEquals("fact", data().mode)
        assertEquals("", data().author)
        mode("joke")
        // Nothing to fetch with: a quote stands in.
        assertEquals("quote", data().mode)
        runBlocking { ws.cache.put("joke", """{"day":$day,"step":0,"joke":"Made up."}""", at) }
        assertEquals("joke" to "Made up.", data().let { it.mode to it.text })
        assertEquals("quote", data(key(1)).mode)
    }

    @Test
    fun theModeIsTheOneOfTheExtension() {
        page("dailys")
        ready(hasText("What the card reads out"))
        pick("Show", "Quote")
        quiet()
        assertTrue(stored("ws/").isEmpty())
        pick("Show", "Fact")
        assertEquals(mapOf("ws/dailys/mode" to "\"fact\""), written("ws/"))
    }
}
