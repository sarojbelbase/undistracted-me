package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme

/** The twin of SettingsRow.jsx: a name and what it is for on the left, the control on the right. */
@Composable
fun UmRow(
    title: String,
    modifier: Modifier = Modifier,
    description: String? = null,
    @DrawableRes icon: Int? = null,
    onClick: (() -> Unit)? = null,
    selected: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = UmTheme.colors
    var row = modifier.fillMaxWidth()
    if (onClick != null) row = row.clickable(role = Role.Button, onClick = onClick)
    if (selected) {
        // The mark reaches past the words, so they stay in line with the other rows.
        row = row.semantics { this.selected = true }.drawBehind {
            val out = 8.dp.toPx()
            drawRoundRect(
                colors.pick.copy(alpha = 0.14f),
                topLeft = Offset(-out, 0f),
                size = Size(size.width + 2 * out, size.height),
                cornerRadius = CornerRadius(8.dp.toPx()),
            )
        }
    }
    Row(
        row.heightIn(min = TOUCH).padding(vertical = 8.dp),
        Arrangement.spacedBy(16.dp),
        Alignment.CenterVertically,
    ) {
        if (icon != null) UmIcon(icon, colors.accent, 16.dp)
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            UmText(title, UmTheme.type.rowTitle.copy(fontSize = 13.sp))
            if (description != null) UmText(description, UmTheme.type.rowMeta.copy(color = colors.ink5))
        }
        trailing?.invoke()
    }
}
