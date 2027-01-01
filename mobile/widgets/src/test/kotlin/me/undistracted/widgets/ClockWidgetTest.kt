package me.undistracted.widgets

import android.content.Context
import android.os.SystemClock
import android.widget.FrameLayout
import android.widget.TextClock
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.Instant
import java.time.ZoneId
import java.util.TimeZone
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.widgets.clock.ClockWidget
import me.undistracted.widgets.clock.ZoneRow
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.WidgetKey
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlinx.serialization.json.JsonObject

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class ClockWidgetTest : CoreTest() {
    private val key = WidgetKey("clock", "home", "clock", JsonObject(emptyMap()))
    private val zone = ZoneId.of("Asia/Kathmandu")
    private val old = TimeZone.getDefault()

    // TextClock reads the phone's clock, which the pictures need to stand still.
    @Before
    fun stopTheClock() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"))
        SystemClock.setCurrentTimeMillis(at("2027-01-01T04:58:00Z"))
    }

    @After
    fun restore() = TimeZone.setDefault(old)

    private fun at(text: String) = Instant.parse(text).toEpochMilli()

    private fun data(time: String) = runBlocking { ClockWidget.data(ws, key, at(time), zone) }

    @Test
    fun pictures() = WidgetShots.sheet(ClockWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(ClockWidget)

    @Test
    fun formatFollowsTheSettingAndItsOwnChoice() = runBlocking {
        assertEquals(false, data("2027-01-01T04:58:00Z").twelve)
        ws.settings.setApp("clockFormat", JsonPrimitive("12h"))
        assertEquals(true, data("2027-01-01T04:58:00Z").twelve)
        ws.settings.setWidget("clock", "format", JsonPrimitive("24h"))
        assertEquals(false, data("2027-01-01T04:58:00Z").twelve)
    }

    @Test
    fun twoZonesAreShownAndABadOneTakesThePhonesZone() = runBlocking {
        ws.settings.setWidget(
            "clock", "timezones",
            JsonArray(listOf("Asia/Tokyo", "Not/AZone", "Europe/London").map(::JsonPrimitive)),
        )
        val zones = data("2027-01-01T04:58:00Z").zones
        assertEquals(listOf(ZoneRow("Asia/Tokyo", "Tokyo"), ZoneRow("Asia/Kathmandu", "Not/AZone")), zones)
    }

    @Test
    fun greetingChangesAtNextChange() = runBlocking {
        val now = at("2027-01-01T00:00:00Z")
        val next = ClockWidget.nextChange(ws, key, now, zone)
        val before = ClockWidget.data(ws, key, next - 60_000, zone)
        val after = ClockWidget.data(ws, key, next, zone)
        assert(before.prefix != after.prefix || before.label != after.label || before.weekday != after.weekday)
    }

    @Test
    fun theViewIsATextClockOfTheZone() {
        val found = mutableListOf<Pair<String, String>>()
        val activity = org.robolectric.Robolectric.buildActivity(android.app.Activity::class.java).setup().get()
        fun walk(view: android.view.View) {
            if (view is TextClock && view.visibility == android.view.View.VISIBLE) found += "${view.timeZone}" to "${view.text}"
            if (view is android.view.ViewGroup) for (i in 0 until view.childCount) walk(view.getChildAt(i))
        }
        val face = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
                WidgetShots.Sample(ClockWidget, ClockWidget.samples().getValue("full"), 320.dp, 300.dp)
            }
        }
        val views = runBlocking { face.compose(activity, size = DpSize(320.dp, 300.dp)) }
        val host = FrameLayout(activity)
        host.addView(views.apply(activity, host))
        activity.setContentView(host)
        org.robolectric.shadows.ShadowLooper.idleMainLooper()
        walk(host)
        assert("null" to "04:58" in found) { found.toString() }
        assert("Asia/Tokyo" to "01:58" in found) { found.toString() }
    }
}
