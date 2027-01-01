package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme
import me.undistracted.design.toPath
import me.undistracted.model.look.PenStyle
import me.undistracted.model.look.penLoop

/** The twin of IconButton.jsx: [label] is the name TalkBack says. [accent] is the round add button. */
@Composable
fun UmIconButton(
    @DrawableRes icon: Int,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    accent: Boolean = false,
    danger: Boolean = false,
    enabled: Boolean = true,
) {
    val colors = UmTheme.colors
    val ink = when {
        danger -> colors.danger
        accent -> colors.accent
        else -> colors.ink3
    }
    val paper = isPaper
    Box(
        modifier.umPress(onClick, enabled).semantics { contentDescription = label },
        Alignment.Center,
    ) {
        var face = Modifier.size(32.dp).alpha(if (enabled) 1f else DISABLED_ALPHA)
        if (accent) {
            // On paper the round button is a circle in pencil, elsewhere a soft wash.
            face = if (paper) {
                val line: Color = colors.ink3.copy(alpha = 0.42f)
                face.drawWithCache {
                    val d = size.width / density.toDouble()
                    val path = penLoop(d / 2, d / 2, d / 2 - 1.5, d / 2 - 1.7, label, style = PenStyle(width = 1.75, wander = 0.3, step = 2.0)).toPath(density)
                    onDrawBehind { drawPath(path, line) }
                }
            } else {
                face.background(colors.accent.copy(alpha = 0.12f), RoundedCornerShape(14.dp))
            }
        }
        Box(face, Alignment.Center) { UmIcon(icon, ink, 16.dp) }
    }
}
