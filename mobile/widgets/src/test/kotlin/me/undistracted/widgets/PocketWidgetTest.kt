package me.undistracted.widgets

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.pocket.pocket
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.pocket.PocketData
import me.undistracted.widgets.pocket.PocketWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], application = TestApp::class, qualifiers = "w411dp-h891dp-420dpi")
class PocketWidgetTest : CoreTest() {
    private val key = WidgetKey("pocket", "home", "pocket", JsonObject(emptyMap()))
    private var ids = 0

    private fun data() = runBlocking { PocketWidget.data(ws, key, 0, ZoneId.of("UTC")) }

    private fun save(text: String, at: Long) = runBlocking { ws.pocket.saveText(text, at, { "p${++ids}" })!! }

    @Test
    fun pictures() = WidgetShots.sheet(PocketWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(PocketWidget)

    @Test
    fun oneHugeWordAndDevanagariAreTidy() {
        val full = PocketWidget.samples().getValue("full")
        val odd = PocketData(
            100_000,
            listOf(full.rows[0].copy(text = "a".repeat(500), host = "h".repeat(200)), full.rows[3]),
        )
        WidgetShots.assertTidy { w, h -> WidgetShots.Sample(PocketWidget, odd, w, h) }
    }

    @Test
    fun aPhoneThatHidesTextIsSentNone() {
        save("Secret plan", 1)
        save("https://secret.example.com/path", 2)
        val hidden = runBlocking {
            PocketWidget.data(ws, key.copy(local = JsonObject(mapOf("hide" to JsonPrimitive(true)))), 0, ZoneId.of("UTC"))
        }
        val sent = Json.encodeToString(PocketData.serializer(), hidden)
        assertTrue(sent, "ecret" !in sent)
        assertTrue(hidden.hidden && hidden.total == 2 && PocketWidget.hideLabel != null)
        for (scale in listOf(1f, 2f)) {
            WidgetShots.withFontScale(scale) {
                WidgetShots.assertTidy { w, h -> WidgetShots.Sample(PocketWidget, hidden, w, h) }
            }
        }
    }

    @Test
    fun newestFirstCutToThirtyRowsAndDeletedOnesLeftOut() {
        for (i in 1..32) save("note $i", i.toLong())
        runBlocking { ws.pocket.delete("p32") }
        val data = data()
        assertEquals(31, data.total)
        assertEquals(30, data.rows.size)
        // Deleting moved nothing: the newest live one is on top.
        assertEquals("note 31", data.rows.first().text)
    }

    @Test
    fun onlyAWebAddressIsOpenedFromTheWidget() {
        save("intent://scan/#Intent;scheme=zxing;end", 1)
        save("javascript:alert(1)", 2)
        save("https://example.com/page", 3)
        save("see https://example.com/other today", 4)
        val rows = data().rows
        assertEquals(listOf(null, "https://example.com/page", null, null), rows.map { it.url })
        assertEquals("example.com", rows[1].host)
        save("https://example.com/" + "a".repeat(600), 5)
        assertNull(data().rows.first().url)
    }

    @Test
    fun theSameRecordsGiveTheSameDataAndNothingChangesByItself() {
        save("one", 1)
        assertEquals(data(), data())
        assertNull(runBlocking { PocketWidget.nextChange(ws, key, 0, ZoneId.of("UTC")) })
    }

    // The button opens the dialog, a link its page and a text the app.
    @Test
    fun taps() {
        val full = PocketWidget.samples().getValue("full")
        val size = DpSize(320.dp, 300.dp)
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: android.content.Context, id: GlanceId) =
                provideContent { WidgetShots.Sample(PocketWidget, full, size.width, size.height) }
        }
        val remote = runBlocking { widget.compose(context, size = size) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val density = activity.resources.displayMetrics.density
        val host = FrameLayout(activity)
        host.addView(
            remote.apply(activity, host),
            FrameLayout.LayoutParams((320 * density).toInt(), (300 * density).toInt()),
        )
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        val application = shadowOf(context as Application)

        fun tap(name: String): Intent {
            val view = find(host) { it.isClickable && it.contentDescription?.startsWith(name) == true }
                ?: find(host) { it.contentDescription?.startsWith(name) == true }!!.parent as View
            view.performClick()
            ShadowLooper.idleMainLooper()
            var intent = application.nextStartedActivity
            while (intent != null && intent.action != Intent.ACTION_VIEW && intent.action?.startsWith("me.undistracted.app.") != true) {
                @Suppress("DEPRECATION")
                intent = intent.extras?.keySet()?.firstNotNullOfOrNull { intent.extras!!.get(it) as? Intent }
            }
            return checkNotNull(intent) { "no intent for $name" }
        }

        assertEquals("me.undistracted.app.DIALOG", tap("Save to Pocket").action)
        val link = tap("MDN Web Docs")
        assertEquals(Intent.ACTION_VIEW to "https://developer.mozilla.org", link.action to link.dataString)
        assertEquals("me.undistracted.app.OPEN", tap("Make distractions").action)
        assertTrue(tap("24 saves").getStringExtra("feature") == "pocket")
    }

    private fun find(view: View, wanted: (View) -> Boolean): View? {
        if (view.visibility != View.VISIBLE) return null
        if (wanted(view)) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) find(view.getChildAt(i), wanted)?.let { return it }
        }
        return null
    }
}
