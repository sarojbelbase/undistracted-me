package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme

/** The twin of EmptyState.jsx: an icon, a title, one line and one action. [row] puts the icon beside the words. */
@Composable
fun UmEmpty(
    title: String,
    modifier: Modifier = Modifier,
    text: String? = null,
    @DrawableRes icon: Int? = null,
    row: Boolean = false,
    action: (@Composable () -> Unit)? = null,
) {
    val colors = UmTheme.colors
    val plate: @Composable () -> Unit = {
        if (icon != null) {
            Box(
                Modifier
                    .size(if (row) 34.dp else 48.dp)
                    .background(colors.accent.copy(alpha = 0.12f), CircleShape)
                    .border(1.dp, colors.accent.copy(alpha = 0.16f), CircleShape),
                Alignment.Center,
            ) { UmIcon(icon, colors.accent, if (row) 18.dp else 24.dp) }
        }
    }
    val align = if (row) TextAlign.Start else TextAlign.Center
    val words: @Composable () -> Unit = {
        Column(
            verticalArrangement = Arrangement.spacedBy(4.dp),
            horizontalAlignment = if (row) Alignment.Start else Alignment.CenterHorizontally,
        ) {
            UmText(
                title,
                UmTheme.type.body.copy(fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = colors.ink2, textAlign = align),
                Modifier.semantics { heading() },
            )
            if (text != null) {
                UmText(text, UmTheme.type.caption.copy(textAlign = align), Modifier.widthIn(max = 210.dp))
            }
            action?.invoke()
        }
    }
    if (row) {
        Row(
            modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
            Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
            Alignment.CenterVertically,
        ) {
            plate()
            words()
        }
    } else {
        Column(
            modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 28.dp),
            Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
            Alignment.CenterHorizontally,
        ) {
            plate()
            words()
        }
    }
}
