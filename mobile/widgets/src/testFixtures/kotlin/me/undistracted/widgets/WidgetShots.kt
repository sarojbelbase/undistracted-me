package me.undistracted.widgets

import android.app.Activity
import android.content.Context
import android.graphics.Outline
import android.os.Parcel
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.AdapterView
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import me.undistracted.design.Look
import me.undistracted.design.Shots
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec
import me.undistracted.widgets.core.prepared
import org.robolectric.RuntimeEnvironment
import kotlinx.serialization.json.JsonObject
import androidx.compose.runtime.CompositionLocalProvider
import androidx.glance.LocalContext
import org.robolectric.Robolectric
import org.robolectric.shadows.ShadowLooper
import kotlin.math.roundToInt

/** Pictures and layout checks of a widget face at every size that matters. */
object WidgetShots {
    val sizes: List<DpSize> = listOf(
        48 to 48, 110 to 110, 180 to 56, 110 to 220, 180 to 143, 187 to 187, 320 to 143, 320 to 300, 560 to 480,
    ).map { (w, h) -> DpSize(w.dp, h.dp) }

    private const val PARCEL_LIMIT = 500 * 1024

    /** The corners that launchers cut a widget to. The pictures are drawn inside them. */
    private val radii = listOf(16, 24, 28, 32)

    private val styles = listOf("paper", "glass", "retro", "solid")
    private val looksSize = DpSize(187.dp, 187.dp)
    private val familySizes = listOf(DpSize(110.dp, 110.dp), DpSize(187.dp, 143.dp), DpSize(320.dp, 143.dp))

    private fun look(style: String, mode: String) = Look(style, mode, "Cocoa", "nord")

    /**
     * The pictures of one widget. Kept in git: `<type>-family`, three sizes in every style.
     * Only to look at, in `mobile/build/look`: `<type>-<sample>` has all [sizes] in Paper
     * light, `<type>-looks` one size in every style and mode, `<type>-font13` and `-font20`
     * the first sample with large type.
     */
    fun <D : Any> sheet(spec: WidgetSpec<D>, prefix: String = spec.type) {
        val samples = spec.samples()
        for ((name, data) in samples) sheet("$prefix-$name") { w, h -> Sample(spec, data, w, h) }
        val first = samples.values.firstOrNull() ?: return
        Shots.bigScreen()
        if (prefix == spec.type) {
            Shots.views(
                "$prefix-family",
                styles.flatMap { style ->
                    familySizes.mapIndexed { i, size ->
                        val remote = compose(size) { w, h -> Sample(spec, first, w, h, look(style, "light")) }
                        "$style ${size.label()}" to { context: Context -> host(context, remote, size, radii[i + 1]) }
                    }
                },
                photo = false,
            )
        }
        Shots.views(
            "$prefix-looks",
            styles.flatMap { style ->
                listOf("light", "dark").map { mode ->
                    val remote = compose(looksSize) { w, h -> Sample(spec, first, w, h, look(style, mode)) }
                    "$style $mode" to { context: Context -> host(context, remote, looksSize, 28) }
                }
            },
            look = true,
        )
        for (scale in listOf(1.3f, 2.0f)) {
            withFontScale(scale) {
                sheet("$prefix-font${(scale * 10).roundToInt()}") { w, h -> Sample(spec, first, w, h) }
            }
        }
    }

    /** Every sample at every size and font scale. */
    fun <D : Any> assertTidy(spec: WidgetSpec<D>) {
        for (scale in listOf(1f, 1.3f, 2.0f)) {
            withFontScale(scale) {
                for ((name, data) in spec.samples()) {
                    try {
                        assertTidy { w, h -> Sample(spec, data, w, h) }
                    } catch (e: AssertionError) {
                        throw AssertionError("sample $name at font $scale: ${e.message}", e)
                    }
                }
            }
        }
    }

    /** A sample as the home screen gets it: cut as the pusher cuts it. */
    @Composable
    fun <D : Any> Sample(spec: WidgetSpec<D>, data: D, w: Dp, h: Dp, look: Look = look("paper", "light")) {
        val box = FaceBox(w, h, LocalContext.current.resources.configuration.fontScale)
        val key = WidgetKey(spec.type, "home", spec.type, JsonObject(emptyMap()))
        CompositionLocalProvider(LocalWidgetKey provides key) {
            spec.Face(prepared(spec, data).first, box, WidgetTheme(look, spec.type))
        }
    }

    fun withFontScale(scale: Float, block: () -> Unit) {
        RuntimeEnvironment.setFontScale(scale)
        try {
            block()
        } finally {
            RuntimeEnvironment.setFontScale(1f)
        }
    }

    /** One picture with the face at all [sizes], in `mobile/build/look`. */
    fun sheet(name: String, face: @Composable (w: Dp, h: Dp) -> Unit) {
        Shots.bigScreen()
        Shots.views(
            name,
            sizes.mapIndexed { i, size ->
                val remote = compose(size, face)
                size.label() to { context: Context -> host(context, remote, size, radii[i % radii.size]) }
            },
            look = true,
        )
    }

    /** Fails with every fault found at any of the [sizes]. */
    fun assertTidy(face: @Composable (w: Dp, h: Dp) -> Unit) {
        Shots.bigScreen()
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val faults = sizes.flatMap { size ->
            val remote = compose(size, face)
            val host = host(activity, remote, size)
            activity.setContentView(FrameLayout(activity).apply { addView(host, host.layoutParams) })
            ShadowLooper.idleMainLooper()
            val found = mutableListOf<String>()
            walk(host, found)
            val bytes = parcelSize(remote)
            if (bytes >= PARCEL_LIMIT) found += "parcel of $bytes bytes, the limit is $PARCEL_LIMIT"
            found.map { "${size.label()}: $it" }
        }
        activity.finish()
        if (faults.isNotEmpty()) throw AssertionError("Face is not tidy:\n" + faults.joinToString("\n"))
    }

    private fun DpSize.label() = "${width.value.roundToInt()}x${height.value.roundToInt()}"

    fun compose(size: DpSize, face: @Composable (Dp, Dp) -> Unit): RemoteViews {
        // No error layout: a face that throws must fail the test, not draw the error card.
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id: GlanceId) =
                provideContent { face(size.width, size.height) }
        }
        return runBlocking { widget.compose(ApplicationProvider.getApplicationContext(), size = size) }
    }

    // A box of exactly the widget's size with the applied views inside, as on a home screen.
    // With [corner] it is cut to that radius in dp, as a launcher cuts it.
    private fun host(context: Context, remote: RemoteViews, size: DpSize, corner: Int? = null): FrameLayout {
        val density = context.resources.displayMetrics.density
        val w = (size.width.value * density).roundToInt()
        val h = (size.height.value * density).roundToInt()
        return FrameLayout(context).apply {
            layoutParams = FrameLayout.LayoutParams(w, h)
            addView(remote.apply(context, this), FrameLayout.LayoutParams(w, h))
            if (corner != null) {
                outlineProvider = object : ViewOutlineProvider() {
                    override fun getOutline(view: View, outline: Outline) =
                        outline.setRoundRect(0, 0, view.width, view.height, corner * density)
                }
                clipToOutline = true
            }
        }
    }

    private fun parcelSize(remote: RemoteViews): Int {
        val parcel = Parcel.obtain()
        return try {
            remote.writeToParcel(parcel, 0)
            parcel.dataSize()
        } finally {
            parcel.recycle()
        }
    }

    private fun walk(view: View, faults: MutableList<String>) {
        if (view.visibility != View.VISIBLE) return
        if (view is TextView) checkText(view, faults)
        // A list takes the taps of its rows and is no target itself.
        if (view !is AdapterView<*> && (view.isClickable || view.hasOnClickListeners()) && !named(view)) {
            faults += "clickable ${view.javaClass.simpleName} without a description or text"
        }
        // The rows of a list scroll, so they may reach past its edge.
        if (view !is ViewGroup) return
        for (i in 0 until view.childCount) {
            val child = view.getChildAt(i)
            if (child.visibility == View.VISIBLE && view !is AdapterView<*> &&
                (child.left < 0 || child.top < 0 || child.right > view.width || child.bottom > view.height)
            ) {
                faults += "child outside its parent: ${describe(child)} at " +
                    "[${child.left},${child.top},${child.right},${child.bottom}] in ${view.width}x${view.height}"
            }
            walk(child, faults)
        }
    }

    private fun checkText(view: TextView, faults: MutableList<String>) {
        val text = view.text
        if (text.isEmpty()) return
        val layout = view.layout
        if (layout == null || layout.lineCount == 0) {
            faults += "text not drawn: \"$text\""
            return
        }
        val lines = minOf(layout.lineCount, view.maxLines.takeIf { it > 0 } ?: layout.lineCount)
        val width = view.width - view.compoundPaddingLeft - view.compoundPaddingRight
        val height = view.height - view.compoundPaddingTop - view.compoundPaddingBottom
        when {
            (0 until lines).any { layout.getEllipsisCount(it) > 0 } -> faults += "text cut with an ellipsis: \"$text\""
            layout.getLineEnd(lines - 1) < text.length -> faults += "text has more lines than allowed: \"$text\""
            layout.getLineBottom(lines - 1) > height -> faults += "text line cut in height: \"$text\""
            (0 until lines).any { layout.getLineMax(it) > width + 1 } -> faults += "text line cut in width: \"$text\""
        }
    }

    private fun named(view: View): Boolean =
        !view.contentDescription.isNullOrBlank() ||
            (view is TextView && view.text.isNotBlank()) ||
            (view is ViewGroup && (0 until view.childCount).any {
                val child = view.getChildAt(it)
                child.visibility == View.VISIBLE && named(child)
            })

    private fun describe(view: View) =
        view.javaClass.simpleName + ((view as? TextView)?.text?.takeIf { it.isNotEmpty() }?.let { " \"$it\"" } ?: "")
}
