package me.undistracted.design

import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.util.LruCache
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

// The paper tile is 480 px wide and is drawn 480 dp wide, as on the web. Decoded once.
private val tiles = HashMap<Int, ImageBitmap>()

private fun tile(resources: Resources, id: Int) = tiles.getOrPut(id) { ImageBitmap.imageResource(resources, id) }

/** The paper grain over what is drawn behind the content. */
@Composable
fun Modifier.paperGrain(shape: Shape): Modifier {
    val grain = tile(LocalResources.current, if (UmTheme.dark) R.drawable.paper_dark else R.drawable.paper_light)
    return drawWithCache {
        val shader = ImageShader(grain, TileMode.Repeated, TileMode.Repeated)
        shader.setLocalMatrix(Matrix().apply { setScale(density, density) })
        val outline = shape.createOutline(size, layoutDirection, this)
        val brush = ShaderBrush(shader)
        onDrawBehind { drawOutline(outline, brush) }
    }
}

/** A CSS linear gradient: the angle turns clockwise from "to top" and the corners get the end colors. */
internal fun Modifier.cssLinearGradient(gradient: CssGradient, shape: Shape): Modifier = drawWithCache {
    val radians = Math.toRadians(gradient.angle.toDouble())
    val dx = sin(radians).toFloat()
    val dy = -cos(radians).toFloat()
    val half = (abs(size.width * dx) + abs(size.height * dy)) / 2
    val step = Offset(dx * half, dy * half)
    val brush = Brush.linearGradient(
        *gradient.stops.zip(gradient.colors).toTypedArray(),
        start = size.center() - step,
        end = size.center() + step,
    )
    val outline = shape.createOutline(size, layoutDirection, this)
    onDrawBehind { drawOutline(outline, brush) }
}

private fun Size.center() = Offset(width / 2, height / 2)

// A blurred shadow carries no detail, so it is made a quarter of the size and scaled up.
private const val SHADOW_SCALE = 0.25f

// A list that scrolls makes its cards again and again, and a blur takes long. The bitmap is
// alpha only, so one serves every color.
private val shadows = object : LruCache<Any, Bitmap>(2 * 1024 * 1024) {
    override fun sizeOf(key: Any, value: Bitmap) = value.byteCount
}

/** The blur of [outline], of [size], with room for the whole fade around it. */
internal fun shadowBitmap(outline: Outline, size: Size, sigma: Float, scale: Float): Bitmap {
    val key = listOf(outline, size, sigma, scale)
    shadows.get(key)?.let { return it }
    val room = 3 * sigma
    val wide = ceil((size.width + 2 * room) * scale).toInt()
    val high = ceil((size.height + 2 * room) * scale).toInt()
    val bitmap = Bitmap.createBitmap(wide, high, Bitmap.Config.ALPHA_8)
    val blur = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        // BlurMaskFilter takes a radius, from which Skia makes sigma = radius / sqrt(3) + 0.5. The
        // canvas scales that sigma together with the shape.
        val radius = (sigma - 0.5f) * sqrt(3f)
        if (radius > 0) maskFilter = BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL)
    }
    val path = Path().apply { addOutline(outline) }
    android.graphics.Canvas(bitmap).apply {
        scale(scale, scale)
        translate(room, room)
        drawPath(path.asAndroidPath(), blur)
    }
    shadows.put(key, bitmap)
    return bitmap
}

/**
 * One CSS outer shadow of [shape]. Compose's own `dropShadow` ends its bitmap one blur away from
 * the shape, where the shadow is not yet gone: a faint rectangle shows around a card. This one
 * has room for the whole fade. With [outsideOnly] nothing is drawn inside [shape].
 *
 * With [stretched] the blur is made once, of a small box with the same corners, and drawn as a
 * nine patch, so that a sheet of any size costs nothing new. [alpha] is read while drawing.
 */
internal fun Modifier.cssShadow(
    shape: Shape,
    shadow: CssShadow,
    outsideOnly: Boolean,
    alpha: () -> Float = { 1f },
    stretched: Boolean = false,
): Modifier = drawWithCache {
    val sigma = shadow.blur.dp.toPx() / 2
    val scale = if (shadow.blur >= 8f) SHADOW_SCALE else 1f
    val spread = shadow.spread.dp.toPx()
    val room = 3 * sigma
    val grown = Size(size.width + 2 * spread, size.height + 2 * spread)
    if (grown.width <= 0 || grown.height <= 0) return@drawWithCache onDrawBehind {}
    val corner = shape.createOutline(grown, layoutDirection, this).let { outline ->
        if (outline is Outline.Rounded) {
            with(outline.roundRect) {
                maxOf(topLeftCornerRadius.x, topRightCornerRadius.x, bottomRightCornerRadius.x, bottomLeftCornerRadius.x)
            }
        } else {
            0f
        }
    }
    // The blur reaches [room] inward too: only past that and the corner is every row the same.
    val slice = corner + room
    val small = ceil(2 * slice + 2 / scale)
    val box = if (stretched) Size(minOf(small, grown.width), minOf(small, grown.height)) else grown
    val bitmap = shadowBitmap(shape.createOutline(box, layoutDirection, this), box, sigma, scale)
    val left = shadow.x.dp.toPx() - spread - room
    val top = shadow.y.dp.toPx() - spread - room
    // Where the slices are cut, in the bitmap and on the card. A box that was not shrunk is one slice.
    fun cuts(length: Int, full: Float, shrunk: Boolean, from: Float): Pair<IntArray, FloatArray> {
        if (!shrunk) return intArrayOf(0, length) to floatArrayOf(from, from + length / scale)
        val edge = ceil((room + slice) * scale).toInt().coerceAtMost((length - 1) / 2)
        val to = from + full + 2 * room
        val inner = (edge / scale).roundToInt()
        return intArrayOf(0, edge, length - edge, length) to
            floatArrayOf(from, from.roundToInt().toFloat() + inner, to.roundToInt().toFloat() - inner, to)
    }
    val (srcX, dstX) = cuts(bitmap.width, grown.width, box.width < grown.width, left)
    val (srcY, dstY) = cuts(bitmap.height, grown.height, box.height < grown.height, top)
    val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply { color = shadow.color.toArgb() }
    val full = paint.alpha
    val inside = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
    val from = Rect()
    val to = RectF()
    onDrawBehind {
        paint.alpha = (full * alpha()).roundToInt()
        fun patches() {
            val canvas = drawContext.canvas.nativeCanvas
            for (i in 0 until srcX.size - 1) for (j in 0 until srcY.size - 1) {
                from.set(srcX[i], srcY[j], srcX[i + 1], srcY[j + 1])
                to.set(dstX[i], dstY[j], dstX[i + 1], dstY[j + 1])
                canvas.drawBitmap(bitmap, from, to, paint)
            }
        }
        if (outsideOnly) clipPath(inside, ClipOp.Difference) { patches() } else patches()
    }
}

/**
 * The surface of a card in the look in use: paper with grain, light and a pen
 * line, flat for Solid and Retro, see-through for Glass. It draws and does not
 * clip or pad the content.
 */
@Composable
fun Modifier.umCard(seed: String): Modifier = umSurface(seed, { 1f })

/** [umCard] whose shadow can fade, as under a pressed sheet. */
@Composable
internal fun Modifier.umSurface(seed: String, shadowAlpha: () -> Float, stretched: Boolean = false): Modifier {
    val colors = UmTheme.colors
    val card = UmTheme.card
    val style = UmTheme.look.cardStyle
    // The paper sheet ends under the pen line, so no rim of it shows outside.
    val shape = if (style == "paper") remember(seed) { PenSheet(seed) } else card.shape
    var out: Modifier = this
    // Behind a see-through fill a shadow would show as a grey haze inside the card.
    for (s in card.shadows) out = out.cssShadow(card.shape, s, outsideOnly = colors.cardBg.alpha < 1f, alpha = shadowAlpha, stretched = stretched)
    out = out.background(colors.cardBg, shape)
    if (style == "paper") out = out.paperGrain(shape)
    card.gradient?.let { out = out.cssLinearGradient(it, shape) }
    return when {
        style == "paper" -> out.penOutline(seed, penLineColor())
        card.borderWidth > 0.dp -> out.border(card.borderWidth, colors.cardBorder, card.shape)
        else -> out
    }
}
