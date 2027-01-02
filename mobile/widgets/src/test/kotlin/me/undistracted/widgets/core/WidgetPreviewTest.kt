package me.undistracted.widgets.core

import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.Look
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi", application = TestApp::class)
class WidgetPreviewTest : CoreTest() {
    private val size = DpSize(320.dp, 300.dp)
    private val light = Look.of(null)
    private val dark = light.copy(mode = "dark")
    private val clock = WidgetKey("clock", "home", "clock", JsonObject(emptyMap()))

    @Before
    fun host() {
        pusher()
    }

    private fun views(type: String, look: Look = light, key: WidgetKey? = null) =
        runBlocking { WidgetPreview.views(context, type, size, look, key = key) }

    private fun texts(views: RemoteViews): List<TextView> {
        val found = mutableListOf<TextView>()
        fun walk(view: View) {
            if (view.visibility != View.VISIBLE) return
            if (view is TextView) found += view
            if (view is ViewGroup) for (i in 0 until view.childCount) walk(view.getChildAt(i))
        }
        walk(views.apply(context, FrameLayout(context)))
        return found
    }

    private fun words(views: RemoteViews) = texts(views).joinToString(" ") { it.text }

    @Test
    fun aWidgetThatIsNotBuiltHasNoFace() = assertNull(views("weather"))

    @Test
    fun theSampleStandsInWithoutAKey() {
        val made = views("expense")!!
        assertTrue(words(made), "208.75" in words(made))
    }

    @Test
    fun withAKeyTheRealSettingsShow() = runBlocking {
        ws.settings.setWidget("clock", "timezones", JsonArray(listOf(JsonPrimitive("Europe/London"))))
        val sample = words(views("clock")!!)
        assertTrue(sample, "London" !in sample)
        // It failed once in a full run and did not say what was drawn.
        val real = words(views("clock", key = clock)!!)
        assertTrue(real, "London" in real)
    }

    @Test
    fun onlyMadeUpFacesAreKept() {
        assertSame(views("notes"), views("notes"))
        assertNotSame(views("notes"), views("notes", dark))
        assertNotSame(views("clock", key = clock), views("clock", key = clock))
    }

    @Test
    fun theDarkLookDrawsOtherColors() {
        fun ink(look: Look) = texts(views("tasks", look)!!).first { it.text.isNotBlank() }.currentTextColor
        assertTrue(ink(light) != ink(dark))
        assertNotNull(views("tasks", light.copy(mode = "auto")))
    }
}
