package me.undistracted.design

import android.content.res.Resources
import android.graphics.Matrix
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalGraphicsContext
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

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
private fun Modifier.cssLinearGradient(gradient: CssGradient, shape: Shape): Modifier = drawWithCache {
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

private fun androidx.compose.ui.geometry.Size.center() = Offset(width / 2, height / 2)

/** A drop shadow that is drawn only outside [shape]. */
@Composable
private fun Modifier.outsideShadow(shape: Shape, shadow: Shadow): Modifier {
    val context = LocalGraphicsContext.current
    val painter = remember(context, shape, shadow) { context.shadowContext.createDropShadowPainter(shape, shadow) }
    return drawWithCache {
        val inside = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
        onDrawBehind {
            clipPath(inside, ClipOp.Difference) {
                with(painter) { draw(size) }
            }
        }
    }
}

/**
 * The surface of a card in the look in use: paper with grain, light and a pen
 * line, flat for Solid and Retro, see-through for Glass. It draws and does not
 * clip or pad the content.
 */
@Composable
fun Modifier.umCard(seed: String): Modifier {
    val colors = UmTheme.colors
    val card = UmTheme.card
    val style = UmTheme.look.cardStyle
    // The paper sheet ends under the pen line, so no rim of it shows outside.
    val shape = if (style == "paper") remember(seed) { PenSheet(seed) } else card.shape
    var out: Modifier = this
    for (s in card.shadows) {
        val shadow = Shadow(s.blur.dp, s.color, s.spread.dp, DpOffset(s.x.dp, s.y.dp))
        // Behind a see-through fill a shadow would show as a grey haze inside the card.
        out = if (colors.cardBg.alpha < 1f) out.outsideShadow(card.shape, shadow) else out.dropShadow(shape, shadow)
    }
    out = out.background(colors.cardBg, shape)
    if (style == "paper") out = out.paperGrain(shape)
    card.gradient?.let { out = out.cssLinearGradient(it, shape) }
    return when {
        style == "paper" -> out.penOutline(seed, penLineColor())
        card.borderWidth > 0.dp -> out.border(card.borderWidth, colors.cardBorder, card.shape)
        else -> out
    }
}
