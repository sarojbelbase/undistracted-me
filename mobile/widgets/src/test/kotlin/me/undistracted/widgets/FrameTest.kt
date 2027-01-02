package me.undistracted.widgets

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.RemoteViews
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import java.io.File
import kotlin.math.roundToInt
import me.undistracted.design.Look
import me.undistracted.design.Shots
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.WidgetCard
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

/** The card and its line at every size and every corner a launcher may cut. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class FrameTest {
    private val sizes = listOf(48 to 48, 56 to 180, 72 to 72, 88 to 88, 110 to 110, 180 to 56, 187 to 143, 320 to 143, 320 to 300, 560 to 480)
        .map { (w, h) -> DpSize(w.dp, h.dp) }
    private val radii = listOf(0, 16, 24, 28, 32, 48)
    private val styles = listOf("paper", "glass", "retro", "solid")

    private val activity by lazy {
        Shots.bigScreen()
        Robolectric.buildActivity(Activity::class.java).setup().get()
    }
    private val density get() = activity.resources.displayMetrics.density

    private fun px(dp: Dp) = (dp.value * density).roundToInt()

    private fun theme(style: String, mode: String, radius: Int?) =
        WidgetTheme(Look(style, mode, "Cocoa", "nord"), "expense", radius = radius?.dp)

    private fun card(theme: WidgetTheme, size: DpSize): RemoteViews =
        WidgetShots.compose(size) { w, h -> WidgetCard(theme, FaceBox(w, h)) {} }

    /** Applied and laid out at exactly the widget's size. */
    private fun laidOut(remote: RemoteViews, size: DpSize): View {
        val host = FrameLayout(activity)
        val view = remote.apply(activity, host)
        host.addView(view, FrameLayout.LayoutParams(px(size.width), px(size.height)))
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        return view
    }

    private fun draw(view: View): Bitmap =
        Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }

    private fun all(view: View): List<View> =
        listOf(view) + ((view as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { all(g.getChildAt(it)) } } ?: emptyList())

    /** The pen line on its own: the one picture that lies over the card. */
    private fun line(theme: WidgetTheme, size: DpSize): Bitmap {
        val root = laidOut(card(theme, size), size)
        val image = images(root).also { assertEquals("the card and its line", 2, it.size) }.last()
        assertEquals("the line fills the card", root.width to root.height, image.width to image.height)
        return draw(image)
    }

    /** The card's own picture and, over it, its line. */
    private fun images(root: View) =
        all(root).filterIsInstance<ImageView>().filter { it.drawable != null && it.visibility == View.VISIBLE }

    private fun Bitmap.alpha(x: Int, y: Int) = Color.alpha(getPixel(x, y))

    @Test
    fun noPixelOfTheLineIsCut() {
        val cut = mutableListOf<String>()
        for (size in sizes) {
            // The line does not follow the card's radius, so one card stands for all of them.
            val line = line(theme("paper", "light", null), size)
            val w = line.width
            val h = line.height
            // A tile keeps its line whole up to 36 dp only (WidgetTheme.line).
            val tile = minOf(size.width, size.height).let { it > 72.dp && it < 120.dp }
            for (radius in if (tile) radii.map { minOf(it, 36) } else radii) {
                val r = minOf(radius * density, w / 2f, h / 2f)
                var out = 0
                for (y in 0 until h) for (x in 0 until w) {
                    if (line.alpha(x, y) < 24) continue
                    val dx = maxOf(r - (x + 0.5f), (x + 0.5f) - (w - r), 0f)
                    val dy = maxOf(r - (y + 0.5f), (y + 0.5f) - (h - r), 0f)
                    // One pixel in from the cut, where the launcher's own soft edge is.
                    if (dx > 0 && dy > 0 && dx * dx + dy * dy > (r - 1) * (r - 1)) out++
                }
                if (out > 0) cut += "${size.width.value.toInt()}x${size.height.value.toInt()} at $radius: $out px"
            }
        }
        assertTrue("cut: $cut", cut.isEmpty())
    }

    /** From one edge inwards: how far in the line starts and how much of it there is, in pixels. */
    private fun across(line: Bitmap, edge: Int, at: Float): Pair<Int, Float> {
        val depth = px(14.dp)
        val values = (0 until depth).map { d ->
            val along = ((if (edge % 2 == 0) line.width else line.height) * at).roundToInt()
            when (edge) {
                0 -> line.alpha(along, d)
                1 -> line.alpha(line.width - 1 - d, along)
                2 -> line.alpha(along, line.height - 1 - d)
                else -> line.alpha(d, along)
            }
        }
        val peak = values.max()
        return values.indexOfFirst { it > peak / 2 } to values.sum() / peak.toFloat()
    }

    @Test
    fun theStraightEdgesHaveOneThicknessAndOneDistance() {
        for (mode in listOf("light", "dark")) for (size in sizes.filter { minOf(it.width, it.height) >= 88.dp }) {
            val line = line(theme("paper", mode, null), size)
            val found = (0..3).flatMap { edge ->
                val length = if (edge % 2 == 0) size.width else size.height
                // Ten places between the two drawn corners.
                val from = 44f / length.value // also clear of the plain line's corners
                (0..9).map { across(line, edge, from + (1 - 2 * from) * it / 9f) }
            }
            val starts = found.map { it.first }
            val widths = found.map { it.second }
            val at = "$mode ${size.width.value.toInt()}x${size.height.value.toInt()}"
            assertTrue("$at: distance ${starts.distinct()}", starts.min() >= 0 && starts.max() - starts.min() <= 1)
            assertTrue("$at: 5 dp in, not ${starts.min()} px", starts.min() in px(5.dp) - 1..px(5.dp) + 1)
            assertTrue("$at: thickness ${widths.min()}..${widths.max()}", widths.max() - widths.min() <= 1f)
        }
    }

    /** A narrow card keeps its words 12 dp in (FaceBox.padX), so the line must stay outside of that. */
    @Test
    fun theLineOfATileStaysOutOfTheWords() {
        for (size in listOf(DpSize(88.dp, 88.dp), DpSize(110.dp, 110.dp), DpSize(110.dp, 220.dp))) {
            val line = line(theme("paper", "light", null), size)
            val pad = px(12.dp)
            var over = 0
            for (y in pad until line.height - pad) for (x in pad until line.width - pad) {
                if (line.alpha(x, y) >= 64) over++
            }
            assertEquals("${size.width.value.toInt()}x${size.height.value.toInt()}", 0, over)
        }
    }

    @Test
    fun theCardReachesTheEdgeInEveryStyle() {
        for (style in styles) for (mode in listOf("light", "dark")) for (radius in radii) {
            val size = DpSize(187.dp, 143.dp)
            val picture = draw(laidOut(card(theme(style, mode, radius), size), size))
            val w = picture.width
            val h = picture.height
            listOf(w / 2 to 0, w / 2 to h - 1, 0 to h / 2, w - 1 to h / 2).forEach { (x, y) ->
                assertTrue("$style $mode $radius: nothing at $x,$y", picture.alpha(x, y) > 128)
            }
        }
    }

    @Test
    fun onlyPaperHasALine() {
        for (style in styles) {
            val size = DpSize(187.dp, 143.dp)
            val found = images(laidOut(card(theme(style, "light", null), size), size)).size
            assertEquals(style, if (style == "paper") 2 else 1, found)
        }
    }

    @Test
    fun theRootSaysThatItRoundsItself() {
        for (radius in listOf(null, 24)) {
            val size = DpSize(187.dp, 143.dp)
            val root = laidOut(card(theme("paper", "light", radius), size), size)
            val marked = all(root).singleOrNull { it.id == android.R.id.background }
            assertNotNull("no view is marked as the background", marked)
            assertTrue("it does not clip to its corners", marked!!.clipToOutline)
        }
    }

    @Test
    @Config(sdk = [26])
    fun anOldPhoneGetsRoundCornersFromTheCardItself() {
        for (style in styles) {
            val size = DpSize(187.dp, 143.dp)
            val picture = draw(laidOut(card(theme(style, "light", null), size), size))
            listOf(0 to 0, picture.width - 1 to 0, 0 to picture.height - 1, picture.width - 1 to picture.height - 1)
                .forEach { (x, y) -> assertEquals("$style corner $x,$y", 0, picture.alpha(x, y)) }
        }
    }

    /** Four sizes inside the cut of four launchers, in Paper. The card keeps the phone's own radius. */
    @Test
    fun picture() {
        val shown = listOf(48 to 48, 180 to 56, 110 to 110, 320 to 143).map { (w, h) -> DpSize(w.dp, h.dp) }
        val corners = listOf(0, 24, 32, 48)
        val gap = px(12.dp)
        val label = px(14.dp)
        val cellW = px(320.dp) + gap
        val rows = shown.sumOf { px(it.height) + label + gap }
        val sheet = Bitmap.createBitmap(cellW * corners.size + gap, rows * 2 + gap, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        canvas.drawColor(Color.rgb(110, 125, 140))
        val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 11 * density }
        var y = gap
        for (mode in listOf("light", "dark")) for (size in shown) {
            corners.forEachIndexed { i, corner ->
                val card = draw(laidOut(card(theme("paper", mode, null), size), size))
                val x = gap + i * cellW
                val r = minOf(corner * density, card.width / 2f, card.height / 2f)
                canvas.save()
                canvas.translate(x.toFloat(), y.toFloat())
                canvas.clipPath(
                    Path().apply { addRoundRect(RectF(0f, 0f, card.width.toFloat(), card.height.toFloat()), r, r, Path.Direction.CW) },
                )
                canvas.drawBitmap(card, 0f, 0f, null)
                canvas.restore()
                canvas.drawText(
                    "${size.width.value.toInt()}x${size.height.value.toInt()} cut at $corner",
                    x.toFloat(), y + card.height + label - 4f, text,
                )
            }
            y += px(size.height) + label + gap
        }
        val file = File(Shots.LOOK, "frame.png").apply { parentFile!!.mkdirs() }
        file.outputStream().use { sheet.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
