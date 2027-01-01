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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme

/** A small labelled chip. With [onClick] it can be picked; with [onRemove] it has its own way out. */
@Composable
fun UmChip(
    text: String,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    @DrawableRes icon: Int? = null,
    onClick: (() -> Unit)? = null,
    onRemove: (() -> Unit)? = null,
) {
    val colors = UmTheme.colors
    val ink = if (selected) colors.onPick else colors.ink2
    val radius = if (isPaper) 7.dp else 8.dp
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        var press: Modifier = Modifier
        if (onClick != null) press = Modifier.umPress(onClick).semantics { this.selected = selected }
        Box(press, Alignment.Center) {
            var face = Modifier.heightIn(min = 30.dp).background(
                if (selected) colors.pick else colors.ink1.copy(alpha = 0.04f),
                if (selected) fillShape(text, radius) else RoundedCornerShape(radius),
            )
            if (!selected) face = face.umEdge(colors.ink1.copy(alpha = 0.1f), radius, text, penColor = colors.ink3.copy(alpha = 0.5f))
            Row(face.padding(horizontal = 10.dp, vertical = 6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                if (icon != null) UmIcon(icon, ink, 12.dp)
                UmText(text, UmTheme.type.body.copy(color = ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold))
            }
        }
        if (onRemove != null) {
            val name = stringResource(R.string.ui_remove, text)
            Box(Modifier.umPress(onRemove).semantics { contentDescription = name }, Alignment.Center) {
                UmIcon(UmIcons.XLg, colors.ink4, 10.dp)
            }
        }
    }
}
