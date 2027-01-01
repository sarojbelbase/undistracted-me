package me.undistracted.design

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.colorResource
import me.undistracted.model.look.PenShape
import me.undistracted.model.look.PenStyle
import me.undistracted.model.look.penBox

/** The pen outline as a filled path, [scale] px for each px of the shape. */
fun PenShape.toPath(scale: Float): Path = Path().also { path ->
    points.forEachIndexed { i, p ->
        val x = p.x.toFloat() * scale
        val y = p.y.toFloat() * scale
        if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    path.close()
}

private fun cardLine(width: Double, height: Double, seed: String) =
    penBox(width, height, seed, inset = 0.3, style = PenStyle(width = 2.5))

/** The inside of the pen line of a paper card: up to the middle of the line with the same [seed]. */
internal class PenSheet(private val seed: String) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val px = density.density
        val width = (size.width / px).toDouble()
        val height = (size.height / px).toDouble()
        if (width < 24 || height < 24) return Outline.Rectangle(size.toRect())
        // The outline goes out along one side of the line and back along the other.
        val points = cardLine(width, height, seed).points
        val path = Path()
        for (i in 0 until points.size / 2) {
            val a = points[i]
            val b = points[points.lastIndex - i]
            val x = ((a.x + b.x) / 2).toFloat() * px
            val y = ((a.y + b.y) / 2).toFloat() * px
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
        return Outline.Generic(path)
    }
}

/** The color of the pen line around a paper card. */
@Composable
fun penLineColor(): Color = colorResource(if (UmTheme.dark) R.color.um_pen_line_dark else R.color.um_pen_line_light)

/**
 * The pen line around a paper card, drawn over the content. The same [seed] gives
 * the same line, and it is drawn again only when the size changes.
 */
fun Modifier.penOutline(seed: String, color: Color): Modifier = drawWithCache {
    // The shape is worked out in dp, which is what a CSS px is.
    val width = (size.width / density).toDouble()
    val height = (size.height / density).toDouble()
    val path = if (width < 24 || height < 24) {
        null
    } else {
        cardLine(width, height, seed).toPath(density)
    }
    onDrawWithContent {
        drawContent()
        if (path != null) drawPath(path, color)
    }
}
