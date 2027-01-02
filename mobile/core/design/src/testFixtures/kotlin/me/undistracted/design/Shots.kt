package me.undistracted.design

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.PaintDrawable
import android.graphics.drawable.ShapeDrawable
import android.graphics.drawable.shapes.RectShape
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ComposeView
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.roborazziSystemPropertyTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowLooper
import kotlin.math.roundToInt

/**
 * Makes review pictures: every item with a label, once over a mid grey and once
 * over a photo-like background, in `src/test/pictures/<name>.png` of the module.
 * Needs Robolectric with native graphics. Pictures are written by
 * `recordRoborazzi*` and compared by `verifyRoborazzi*`.
 */
object Shots {
    const val FOLDER = "src/test/pictures"

    /** For pictures that are only looked at: `mobile/build/look` from a module one level under `mobile`. */
    const val LOOK = "../build/look"

    fun sheet(name: String, items: List<Pair<String, @Composable () -> Unit>>, look: Boolean = false) {
        views(
            name,
            items.map { (label, content) ->
                label to { context: Context -> ComposeView(context).apply { setContent(content) } }
            },
            look,
        )
    }

    /**
     * The same sheet for plain views. Each factory is called once for each background.
     * With [look] the picture is written to [LOOK] in every run and compared with nothing.
     * Without [photo] there is the grey ground only, which keeps a kept picture small.
     */
    @OptIn(ExperimentalRoborazziApi::class)
    fun views(name: String, items: List<Pair<String, (Context) -> View>>, look: Boolean = false, photo: Boolean = true) {
        bigScreen()
        val activity: Activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val sheet = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        listOfNotNull(grey(), if (photo) photo() else null).forEach { background ->
            val panel = Flow(activity).apply { this.background = background }
            items.forEach { (label, make) -> panel.addView(cell(activity, label, make(activity))) }
            sheet.addView(panel, LinearLayout.LayoutParams(activity.px(SHEET_WIDTH), WRAP))
        }
        activity.setContentView(sheet, ViewGroup.LayoutParams(WRAP, WRAP))
        ShadowLooper.idleMainLooper()
        check(sheet.height <= activity.resources.displayMetrics.heightPixels) { "Sheet $name is too tall" }
        sheet.captureRoboImage(
            "${if (look) LOOK else FOLDER}/$name.png",
            RoborazziOptions(
                taskType = if (look) RoborazziTaskType.Record else roborazziSystemPropertyTaskType(),
                // A rounded corner is smoothed a little differently with what ran before in the process.
                compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0.001f),
                // The repo keeps every picture for good, so they are kept small.
                recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5),
            ),
        )
        activity.finish()
    }

    /** A screen that holds the widest and tallest sizes. The density stays as the test set it. */
    fun bigScreen() = RuntimeEnvironment.setQualifiers("+w${SHEET_WIDTH}dp-h3600dp")

    private fun cell(context: Context, label: String, content: View) = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        val pad = context.px(8)
        setPadding(pad, pad, pad, pad)
        addView(content, LinearLayout.LayoutParams(content.layoutParams?.width ?: WRAP, content.layoutParams?.height ?: WRAP))
        addView(
            TextView(context).apply {
                text = label
                textSize = 10f
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.BLACK)
                setPadding(context.px(3), 0, context.px(3), 0)
            },
            LinearLayout.LayoutParams(WRAP, WRAP).apply { topMargin = context.px(2) },
        )
    }

    private fun grey() = PaintDrawable(Color.rgb(128, 128, 128))

    // Sky to ground with two soft lights, so a card is judged on busy ground too.
    private fun photo() = ShapeDrawable(RectShape()).apply {
        shaderFactory = object : ShapeDrawable.ShaderFactory() {
            override fun resize(width: Int, height: Int): Shader {
                val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bitmap)
                val w = width.toFloat()
                val h = height.toFloat()
                val paint = Paint()
                paint.shader = LinearGradient(
                    0f, 0f, 0f, h,
                    intArrayOf(Color.rgb(70, 130, 200), Color.rgb(240, 180, 140), Color.rgb(40, 80, 50), Color.rgb(15, 25, 20)),
                    null, Shader.TileMode.CLAMP,
                )
                canvas.drawRect(0f, 0f, w, h, paint)
                listOf(Triple(0.2f, 0.3f, Color.rgb(255, 240, 200)), Triple(0.8f, 0.65f, Color.rgb(200, 60, 90))).forEach { (x, y, c) ->
                    paint.shader = RadialGradient(x * w, y * h, w * 0.3f, c, Color.TRANSPARENT, Shader.TileMode.CLAMP)
                    canvas.drawRect(0f, 0f, w, h, paint)
                }
                flatten(bitmap)
                return BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
            }
        }
    }

    // Bands of colour in place of a smooth fade: the file is far smaller.
    private fun flatten(bitmap: Bitmap) {
        val row = IntArray(bitmap.width)
        for (y in 0 until bitmap.height) {
            bitmap.getPixels(row, 0, row.size, 0, y, row.size, 1)
            for (x in row.indices) row[x] = row[x] and 0xFFF0F0F0.toInt()
            bitmap.setPixels(row, 0, row.size, 0, y, row.size, 1)
        }
    }

    private const val SHEET_WIDTH = 900
    private const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

    private fun Context.px(dp: Int) = (dp * resources.displayMetrics.density).roundToInt()

    /** Children left to right, on a new row when one does not fit. */
    private class Flow(context: Context) : ViewGroup(context) {
        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val width = MeasureSpec.getSize(widthMeasureSpec)
            val free = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
            for (i in 0 until childCount) getChildAt(i).measure(free, free)
            setMeasuredDimension(width, place(width) { _, _, _ -> })
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            place(r - l) { child, x, y -> child.layout(x, y, x + child.measuredWidth, y + child.measuredHeight) }
        }

        private fun place(width: Int, put: (View, Int, Int) -> Unit): Int {
            var x = 0
            var y = 0
            var row = 0
            for (i in 0 until childCount) {
                val child = getChildAt(i)
                if (x > 0 && x + child.measuredWidth > width) {
                    x = 0
                    y += row
                    row = 0
                }
                put(child, x, y)
                x += child.measuredWidth
                row = maxOf(row, child.measuredHeight)
            }
            return y + row
        }
    }
}
