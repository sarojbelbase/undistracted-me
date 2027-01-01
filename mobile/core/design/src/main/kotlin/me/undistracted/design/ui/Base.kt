package me.undistracted.design.ui

import android.provider.Settings
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme
import me.undistracted.design.toPath
import me.undistracted.model.look.PenRandom
import me.undistracted.model.look.PenStyle
import me.undistracted.model.look.penBox

// What the components share. Values are those of app/styles/_ui.scss and _paper.scss.

/** The smallest area a finger can hit. */
internal val TOUCH = 48.dp

internal const val DISABLED_ALPHA = 0.4f

/** Set around a locked control. The lock greys it less than a disabled one, so it can still be read. */
internal val LocalLocked = compositionLocalOf { false }

internal const val LOCKED_ALPHA = 0.55f

internal val isPaper: Boolean @Composable get() = UmTheme.look.cardStyle == "paper"

/** True when the person asked Android to remove animations. */
@Composable
fun reducedMotion(): Boolean {
    val resolver = LocalContext.current.contentResolver
    return remember(resolver) { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/** [millis], or 0 when animations are removed. */
@Composable
fun umDuration(millis: Int): Int = if (reducedMotion()) 0 else millis

@Composable
internal fun UmText(text: String, style: TextStyle, modifier: Modifier = Modifier) {
    BasicText(text, modifier, style)
}

/** An icon that says nothing: the control around it has the name. */
@Composable
internal fun UmIcon(@DrawableRes icon: Int, tint: Color, size: Dp = 16.dp, modifier: Modifier = Modifier) {
    Image(painterResource(icon), null, modifier.size(size), colorFilter = ColorFilter.tint(tint))
}

/** A press target of at least 48 dp, with the ripple of the platform. */
@Composable
internal fun Modifier.umPress(onClick: () -> Unit, enabled: Boolean = true, role: Role = Role.Button, label: String? = null): Modifier {
    val source = remember { MutableInteractionSource() }
    return sizeIn(minWidth = TOUCH, minHeight = TOUCH)
        .clickable(source, ripple(bounded = false), enabled, label, role, onClick)
}

/** On light glass the white edges of the look do not show on a white dialog: canvas.js uses a faint dark one. */
@Composable
internal fun edgeColor(color: Color): Color =
    if (UmTheme.look.cardStyle == "glass" && !UmTheme.dark) Color.Black.copy(alpha = 0.09f) else color

/** A frame around a field or a button: a pen line on paper, 1 dp elsewhere. */
@Composable
internal fun Modifier.umEdge(color: Color, radius: Dp, seed: String, penColor: Color = UmTheme.colors.ink3.copy(alpha = 0.78f)): Modifier {
    if (!isPaper) return border(1.dp, color, RoundedCornerShape(radius))
    return drawWithCache {
        val width = (size.width / density).toDouble()
        val height = (size.height / density).toDouble()
        val path = if (width < 16 || height < 12) {
            null
        } else {
            penBox(width, height, seed, inset = 0.2, radius = radius.value.toDouble(), step = 4.0, style = PenStyle(width = 1.6)).toPath(density)
        }
        onDrawWithContent {
            drawContent()
            if (path != null) drawPath(path, penColor)
        }
    }
}

/** The uneven edge of a marker fill (--pen-marker of the extension): at most 1.2 dp inside the box. */
internal class UmMarker(private val seed: String) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val random = PenRandom(seed)
        val dp = density.density
        val path = Path()
        val w = size.width
        val h = size.height
        fun off() = (random.next() * 1.2 * dp).toFloat()
        val corner = 3 * dp
        val stops = listOf(0.14f, 0.31f, 0.52f, 0.73f, 0.88f)
        path.moveTo(corner, off())
        stops.forEach { path.lineTo(w * it, off()) }
        path.lineTo(w - corner, off())
        path.lineTo(w - off(), corner)
        path.lineTo(w - off(), h / 2)
        path.lineTo(w - off(), h - corner)
        path.lineTo(w - corner, h - off())
        stops.asReversed().forEach { path.lineTo(w * it, h - off()) }
        path.lineTo(corner, h - off())
        path.lineTo(off(), h - corner)
        path.lineTo(off(), h / 2)
        path.lineTo(off(), corner)
        path.close()
        return Outline.Generic(path)
    }
}

/** What an accent fill is cut to: a marker stroke on paper, [radius] corners elsewhere. */
@Composable
internal fun fillShape(seed: String, radius: Dp): Shape = if (isPaper) UmMarker(seed) else RoundedCornerShape(radius)

/** The dot of a selected or centered control. */
@Composable
internal fun Dot(color: Color, width: Dp, height: Dp = 6.dp, modifier: Modifier = Modifier) {
    Box(modifier.size(width, height).background(color, RoundedCornerShape(50)), Alignment.Center) {}
}
