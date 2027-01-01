package me.undistracted.widgets

import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.datetoday.DateData
import me.undistracted.widgets.datetoday.DateTodayWidget
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class DateTodayWidgetTest : CoreTest() {
    private val key = WidgetKey("dateToday", "home", "dateToday", JsonObject(emptyMap()))
    private val newYork = ZoneId.of("America/New_York")
    private val at = Instant.parse("2027-01-01T20:00:00Z").toEpochMilli()

    private fun data() = runBlocking { DateTodayWidget.data(ws, key, at, newYork) }
    private fun next() = runBlocking { DateTodayWidget.nextChange(ws, key, at, newYork) }

    @Test
    fun pictures() = WidgetShots.sheet(DateTodayWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(DateTodayWidget)

    @Test
    fun englishDateIsThePhonesAndChangesAtItsMidnight() {
        assertEquals(DateData("Friday", "January", "01", "2027"), data())
        assertEquals(Instant.parse("2027-01-02T05:00:00Z").toEpochMilli(), next())
    }

    // 20:00 UTC is already the next day in Nepal.
    @Test
    fun nepaliDateKeepsNepalTimeWhileThePhoneIsInNewYork() = runBlocking {
        ws.settings.setApp("dateFormat", JsonPrimitive("bikramSambat"))
        val data = data()
        assertEquals("Saturday", data.weekday)
        assertEquals("Poush", data.month)
        assertEquals("2083", data.year)
        assertEquals(Instant.parse("2027-01-02T18:15:00Z").toEpochMilli(), next())
    }

    @Test
    fun theWidgetsOwnChoiceWins() = runBlocking {
        ws.settings.setApp("dateFormat", JsonPrimitive("bikramSambat"))
        ws.settings.setWidget("dateToday", "language", JsonPrimitive("en"))
        assertEquals("January", data().month)
    }
}
