package me.undistracted.widgets

import android.app.Activity
import android.app.Application
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import me.undistracted.widgets.clock.ClockWidget
import me.undistracted.widgets.core.ConfigActivity
import me.undistracted.widgets.core.LocalAppWidgetId
import me.undistracted.widgets.core.WidgetSpec
import me.undistracted.widgets.datetoday.DateTodayWidget
import me.undistracted.widgets.progress.ProgressWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class TapTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val size = DpSize(187.dp, 187.dp)

    private fun <D : Any> card(spec: WidgetSpec<D>, id: Int?): View {
        val data = spec.samples().values.first()
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id0: GlanceId) = provideContent {
                CompositionLocalProvider(LocalAppWidgetId provides id) { WidgetShots.Sample(spec, data, size.width, size.height) }
            }
        }
        val remote = runBlocking { widget.compose(context, size = size) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val px = (187 * activity.resources.displayMetrics.density).toInt()
        val host = FrameLayout(activity)
        host.addView(remote.apply(activity, host), FrameLayout.LayoutParams(px, px))
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        return host
    }

    private fun find(view: View, wanted: (View) -> Boolean): View? {
        if (view.visibility != View.VISIBLE) return null
        if (wanted(view)) return view
        if (view !is ViewGroup) return null
        return (0 until view.childCount).firstNotNullOfOrNull { find(view.getChildAt(it), wanted) }
    }

    private fun <D : Any> opensItsSettings(spec: WidgetSpec<D>) {
        val host = card(spec, 5)
        val named = checkNotNull(find(host) { it.contentDescription?.endsWith("Opens its settings") == true }) { spec.type }
        val target = if (named.isClickable) named else named.parent as View
        target.performClick()
        ShadowLooper.idleMainLooper()
        var intent = shadowOf(context as Application).nextStartedActivity
        while (intent != null && intent.component?.className != ConfigActivity::class.java.name) {
            @Suppress("DEPRECATION")
            intent = intent.extras?.keySet()?.firstNotNullOfOrNull { intent.extras!!.get(it) as? Intent }
        }
        assertEquals(spec.type, 5, intent!!.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0))
        // Not the launcher's setup, so it does not close by itself.
        assertNull(intent.action)
    }

    @Test
    fun theClockOpensItsSettings() = opensItsSettings(ClockWidget)

    @Test
    fun theDateOpensItsSettings() = opensItsSettings(DateTodayWidget)

    @Test
    fun progressOpensItsSettings() = opensItsSettings(ProgressWidget)

    @Test
    fun aPreviewTakesNoTap() {
        for (spec in listOf(ClockWidget, DateTodayWidget, ProgressWidget)) {
            val host = card(spec, null)
            assertTrue(spec.type, find(host) { it.isClickable || it.hasOnClickListeners() } == null)
        }
    }
}
