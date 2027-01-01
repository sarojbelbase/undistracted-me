package me.undistracted.widgets

import android.app.Activity
import android.content.Context
import android.os.Parcel
import android.view.View
import android.view.ViewGroup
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
import me.undistracted.design.Shots
import org.robolectric.Robolectric
import org.robolectric.shadows.ShadowLooper
import kotlin.math.roundToInt

/** Pictures and layout checks of a widget face at every size that matters. */
object WidgetShots {
    val sizes: List<DpSize> = listOf(
        48 to 48, 110 to 110, 180 to 56, 110 to 220, 180 to 143, 187 to 187, 320 to 143, 320 to 300, 560 to 480,
    ).map { (w, h) -> DpSize(w.dp, h.dp) }

    private const val PARCEL_LIMIT = 500 * 1024

    /** One picture with the face at all [sizes]. */
    fun sheet(name: String, face: @Composable (w: Dp, h: Dp) -> Unit) {
        Shots.bigScreen()
        Shots.views(
            name,
            sizes.map { size ->
                val remote = compose(size, face)
                size.label() to { context: Context -> host(context, remote, size) }
            },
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

    private fun compose(size: DpSize, face: @Composable (Dp, Dp) -> Unit): RemoteViews {
        // No error layout: a face that throws must fail the test, not draw the error card.
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id: GlanceId) =
                provideContent { face(size.width, size.height) }
        }
        return runBlocking { widget.compose(ApplicationProvider.getApplicationContext(), size = size) }
    }

    // A box of exactly the widget's size with the applied views inside, as on a home screen.
    private fun host(context: Context, remote: RemoteViews, size: DpSize): FrameLayout {
        val density = context.resources.displayMetrics.density
        val w = (size.width.value * density).roundToInt()
        val h = (size.height.value * density).roundToInt()
        return FrameLayout(context).apply {
            layoutParams = FrameLayout.LayoutParams(w, h)
            addView(remote.apply(context, this), FrameLayout.LayoutParams(w, h))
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
        if ((view.isClickable || view.hasOnClickListeners()) && !named(view)) {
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
