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

/** The pen outline as a filled path, [scale] px for each px of the shape. */
fun PenShape.toPath(scale: Float): Path = Path().also { path ->
    points.forEachIndexed { i, p ->
        val x = p.x.toFloat() * scale
        val y = p.y.toFloat() * scale
        if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    path.close()
}

/** The inside of the pen line of a paper card: up to the middle of the line with the same [seed]. */
internal class PenSheet(private val seed: String) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val px = density.density
        if (size.width / px < 24 || size.height / px < 24) return Outline.Rectangle(size.toRect())
        return Outline.Generic(PenCache.sheet(size.width, size.height, px, seed))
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
    val path = if (size.width / density < 24 || size.height / density < 24) {
        null
    } else {
        PenCache.line(size.width, size.height, density, seed)
    }
    onDrawWithContent {
        drawContent()
        if (path != null) drawPath(path, color)
    }
}
