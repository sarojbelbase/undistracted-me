package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme

enum class UmTone { Info, Warn, Danger }

/** The twin of Notice.jsx: a boxed message with its buttons under it. */
@Composable
fun UmNotice(
    text: String,
    modifier: Modifier = Modifier,
    tone: UmTone = UmTone.Info,
    actions: (@Composable () -> Unit)? = null,
) {
    val colors = UmTheme.colors
    val (fill, edge, mark) = when (tone) {
        UmTone.Info -> Triple(colors.accent.copy(alpha = 0.06f), colors.accent.copy(alpha = 0.12f), colors.accent)
        UmTone.Warn -> Triple(colors.mono(colors.sunrise).copy(alpha = 0.08f), colors.mono(colors.sunrise).copy(alpha = 0.28f), colors.sunrise)
        UmTone.Danger -> Triple(colors.dangerBg, colors.dangerBorder, colors.danger)
    }
    val shape = RoundedCornerShape(8.dp)
    Column(
        modifier
            .fillMaxWidth()
            .background(fill, shape)
            .border(1.dp, edge, shape)
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        Arrangement.spacedBy(2.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (tone != UmTone.Info) UmIcon(UmIcons.ExclamationTriangleFill, mark, 14.dp)
            UmText(text, UmTheme.type.caption.copy(color = colors.ink2), Modifier.weight(1f))
        }
        if (actions != null) {
            FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp, Alignment.End)) { actions() }
        }
    }
}
