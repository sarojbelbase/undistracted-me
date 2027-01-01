package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme

enum class UmButtonKind { Primary, Soft, Secondary, Ghost, Danger }

enum class UmButtonSize { Md, Sm }

/** The twin of Button.jsx. The seen part is 36 or 30 dp high, the touch area 48 dp. */
@Composable
fun UmButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: UmButtonKind = UmButtonKind.Secondary,
    size: UmButtonSize = UmButtonSize.Md,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
) {
    val colors = UmTheme.colors
    val radius = if (isPaper) 7.dp else 8.dp
    val (fill, ink) = when (kind) {
        UmButtonKind.Primary -> colors.pick to colors.onPick
        UmButtonKind.Soft -> colors.accent.copy(alpha = 0.14f) to colors.accent
        UmButtonKind.Secondary -> colors.panelBg to colors.ink2
        UmButtonKind.Ghost -> Color.Transparent to colors.ink3
        UmButtonKind.Danger -> Color.Transparent to colors.danger
    }
    // The edge of a plain button is nearly the card's color, and greyed out it would be gone.
    val off = !enabled || LocalLocked.current
    val edge = when (kind) {
        UmButtonKind.Soft -> colors.accent.copy(alpha = 0.3f)
        UmButtonKind.Secondary -> if (off) colors.ink3.copy(alpha = 0.6f) else edgeColor(colors.cardBorder)
        UmButtonKind.Danger -> colors.dangerBorder
        else -> null
    }
    val md = size == UmButtonSize.Md
    Box(modifier.umPress(onClick, enabled), Alignment.Center, propagateMinConstraints = true) {
        Box(Modifier, Alignment.Center) {
            var face = Modifier
                .alpha(if (enabled) 1f else DISABLED_ALPHA)
                .heightIn(min = if (md) 36.dp else 30.dp)
                .background(fill, if (kind == UmButtonKind.Primary) fillShape(text, radius) else RoundedCornerShape(radius))
            if (edge != null) {
                face = face.umEdge(edge, radius, text, penColor = if (kind == UmButtonKind.Danger) colors.danger else colors.ink3.copy(alpha = 0.6f))
            }
            Row(
                face.padding(horizontal = if (md) 14.dp else 10.dp, vertical = 4.dp),
                Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                Alignment.CenterVertically,
            ) {
                if (icon != null) UmIcon(icon, ink, 14.dp)
                UmText(text, UmTheme.type.body.copy(color = ink, fontWeight = FontWeight.SemiBold, fontSize = if (md) 13.sp else 12.sp))
            }
        }
    }
}
