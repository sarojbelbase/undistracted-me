package me.undistracted.widgets

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Outline
import android.view.View
import android.view.ViewOutlineProvider
import androidx.activity.ComponentActivity
import android.widget.FrameLayout
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.model.subscriptions.Subscription
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.subscriptions.SubsData
import me.undistracted.widgets.subscriptions.SubscriptionsWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.Robolectric
import org.robolectric.shadows.ShadowLooper
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class SubscriptionsWidgetTest : SettingsTest() {
    private val key = WidgetKey("subscriptions", "home", "subscriptions", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    private val at = Instant.parse("2027-01-01T12:00:00Z").toEpochMilli()

    private fun sub(id: String, amount: Double, start: String, currency: String = "USD", cycle: String = "monthly", paused: Boolean = false) =
        Subscription(id, null, "Service $id", amount, currency, cycle, start, paused, JsonObject(emptyMap()))

    private fun save(vararg subs: Subscription) = runBlocking { subs.forEach { ws.subscriptions.save(it) } }

    private fun data(key: WidgetKey = this.key): SubsData = runBlocking { SubscriptionsWidget.data(ws, key, at, zone) }

    @Test
    fun pictures() = WidgetShots.sheet(SubscriptionsWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(SubscriptionsWidget)

    @Test
    fun oneCurrencyNextFirstAndPausedLast() {
        save(
            sub("later", 12.0, "2026-12-20", cycle = "yearly"),
            sub("stopped", 100.0, "2026-12-01", paused = true),
            sub("today", 10.0, "2026-11-01"),
        )
        val data = data()
        assertEquals(listOf("today", "later", "stopped"), data.rows.map { it.id })
        assertEquals(listOf("$11"), data.totals.map { it.full })
        assertEquals(1, data.currencies)
        assertEquals("Today" to "today", data.rows[0].due to data.rows[0].tone)
        assertEquals("$10/mo", data.rows[0].price)
        assertEquals("$12/yr", data.rows[1].price)
        assertEquals("", data.rows[2].due)
        assertEquals(3, data.count)
    }

    @Test
    fun fourCurrenciesGiveTwoSumsAndTheCount() {
        save(sub("a", 1.0, "2027-01-05"), sub("b", 2.0, "2027-01-05", "EUR"), sub("c", 3.0, "2027-01-05", "NPR"), sub("d", 4.0, "2027-01-05", "INR"))
        save(sub("e", 5.0, "2027-01-05", "INR"))
        val data = data()
        assertEquals(4, data.currencies)
        assertEquals(listOf("₹9", "$1"), data.totals.map { it.full })
    }

    @Test
    fun allPausedHasNoTotal() {
        save(sub("a", 1.0, "2027-01-05", paused = true))
        assertTrue(data().totals.isEmpty())
        WidgetShots.assertTidy { w, h -> WidgetShots.Sample(SubscriptionsWidget, data(), w, h) }
    }

    @Test
    fun hidingKeepsEveryAmountOffTheCard() {
        save(sub("a", 987.0, "2027-01-05"))
        val hidden = data(key.copy(local = JsonObject(mapOf("hide" to JsonPrimitive(true)))))
        assertTrue("987" !in hidden.toString())
        assertEquals("••••/mo", hidden.rows.single().price)
    }

    @Test
    fun theWordsChangeAtMidnight() {
        assertEquals(
            LocalDate.parse("2027-01-02").atStartOfDay(zone).toInstant().toEpochMilli(),
            runBlocking { SubscriptionsWidget.nextChange(ws, key, at, zone) },
        )
    }

    @Test
    fun theSmallestSizeIsKeptWithTheSubscriptions() {
        page("subscriptions")
        ready(androidx.compose.ui.test.hasText("Next bill"))
        compose.onNodeWithText("Total").assertExists()
        pick("Smallest size", "Total")
        quiet()
        assertTrue(stored("sm/").isEmpty())
        pick("Smallest size", "Next bill")
        assertEquals(mapOf("sm/showMonthlyTotal" to "false"), written("sm/"))
        assertTrue(stored("ws/").isEmpty())
        assertEquals(false, runBlocking { ws.subscriptions.showMonthlyTotal().first() })
    }

    @Test
    fun oneListSoNoListToPick() {
        val appWidgetId = 7
        bindings.put(me.undistracted.data.store.BindingRow(appWidgetId, "subscriptions", "home", "subscriptions", "{}"))
        page("subscriptions", appWidgetId)
        ready(androidx.compose.ui.test.hasText("Hide the amounts"))
        compose.onNodeWithText("Same settings as").assertDoesNotExist()
    }

    /** The picture of the launcher's list: 640 by 460 px, Paper light. */
    @Test
    fun launcherPicture() {
        val size = DpSize(320.dp, 230.dp)
        val full = SubscriptionsWidget.samples().getValue("full")
        val remote = WidgetShots.compose(size) { w, h -> WidgetShots.Sample(SubscriptionsWidget, full, w, h) }
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val host = FrameLayout(activity)
        host.addView(remote.apply(activity, host), FrameLayout.LayoutParams(640, 460))
        host.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, 640, 460, 48f)
        }
        host.clipToOutline = true
        activity.setContentView(host, FrameLayout.LayoutParams(640, 460))
        ShadowLooper.idleMainLooper()
        val bitmap = Bitmap.createBitmap(640, 460, Bitmap.Config.ARGB_8888)
        host.draw(Canvas(bitmap))
        activity.finish()
        val made = File("../build/look/preview_subscriptions.webp").apply { parentFile?.mkdirs() }
        made.outputStream().use { bitmap.compress(Bitmap.CompressFormat.WEBP_LOSSY, 85, it) }

        val kept = File("src/main/res/drawable-nodpi/preview_subscriptions.webp")
        assertTrue(kept.length() in 1..25_000)
        assertEquals(640, BitmapFactory.decodeFile(kept.path).width)
    }
}
