package me.undistracted.widgets

import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.progress.ProgressData
import me.undistracted.widgets.progress.ProgressWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class ProgressWidgetTest : CoreTest() {
    private val key = WidgetKey("progress", "home", "progress", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    // A Friday, a fifth of the way through the day.
    private val at = Instant.parse("2027-01-01T04:58:00Z").toEpochMilli()

    private fun data() = runBlocking { ProgressWidget.data(ws, key, at, zone) }

    @Test
    fun pictures() = WidgetShots.sheet(ProgressWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(ProgressWidget)

    @Test
    fun dayByDefaultInTheCalendarOfSettings() = runBlocking {
        assertEquals(ProgressData(20, 5, "Day", "Jan 1"), data())
        ws.settings.setApp("dateFormat", JsonPrimitive("bikramSambat"))
        assertEquals("Poush 17", data().subtitle)
        ws.settings.setWidget("progress", "calendar", JsonPrimitive("ad"))
        assertEquals("Jan 1", data().subtitle)
    }

    @Test
    fun weekStartsOnMonday() = runBlocking {
        ws.settings.setWidget("progress", "period", JsonPrimitive("week"))
        assertEquals("Dec 28 to Jan 3", data().subtitle)
    }

    @Test
    fun yearInBothCalendars() = runBlocking {
        ws.settings.setWidget("progress", "period", JsonPrimitive("year"))
        assertEquals("January 2027", data().subtitle)
        ws.settings.setWidget("progress", "calendar", JsonPrimitive("bs"))
        assertEquals("Poush 2083", data().subtitle)
    }

    @Test
    fun nextChangeIsTheNextPercentAndNeverSooner() = runBlocking {
        val next = ProgressWidget.nextChange(ws, key, at, zone)
        assertTrue(next >= at + 15 * 60_000)
        assertTrue(ProgressWidget.data(ws, key, next, zone).percentage > data().percentage)
    }
}
