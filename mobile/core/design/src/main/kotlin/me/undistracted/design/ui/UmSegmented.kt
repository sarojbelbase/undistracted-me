package me.undistracted.design.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme

/** One choice of a [UmSegmented] or a [UmSelect]. */
data class UmOption<T>(val value: T, val label: String)

/** The twin of SegmentedControl.jsx: equal parts with a thumb that slides to the picked one. */
@Composable
fun <T> UmSegmented(
    options: List<UmOption<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
) {
    val colors = UmTheme.colors
    val (picked, move) = rememberMoved(selected)
    val index = options.indexOfFirst { it.value == picked }
    val at by animateFloatAsState(index.coerceAtLeast(0).toFloat(), tween(umDuration(220)), label = "thumb")
    val thumb = fillShape(label, 9.dp)
    Row(
        modifier
            .fillMaxWidth()
            .background(colors.ink1.copy(alpha = 0.05f), RoundedCornerShape(11.dp))
            .padding(2.dp)
            .drawBehind {
                if (index < 0) return@drawBehind
                val width = size.width / options.size
                val inset = 4.dp.toPx()
                val part = Size(width, size.height - inset * 2)
                val x = if (layoutDirection == LayoutDirection.Rtl) size.width - width * (at + 1) else width * at
                translate(x, inset) { drawOutline(thumb.createOutline(part, layoutDirection, this), colors.pick) }
            }
            .selectableGroup()
            .semantics { contentDescription = label },
    ) {
        options.forEach { option ->
            val on = option.value == picked
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = TOUCH)
                    .selectable(on, role = Role.RadioButton) {
                        move(option.value)
                        onSelect(option.value)
                    }
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                Alignment.Center,
            ) {
                UmText(
                    option.label,
                    UmTheme.type.body.copy(
                        color = if (on) colors.onPick else colors.ink3,
                        fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium,
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                    ),
                )
            }
        }
    }
}
