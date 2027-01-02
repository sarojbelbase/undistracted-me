package me.undistracted.design.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme

/** One choice of a [UmSegmented] or a [UmSelect]. */
data class UmOption<T>(val value: T, val label: String)

/**
 * The twin of SegmentedControl.jsx: equal parts with a thumb that slides to the picked one. When a
 * word does not fit its part, as with large type on a small phone, the parts go under each other.
 */
@Composable
fun <T> UmSegmented(
    options: List<UmOption<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
) {
    val colors = UmTheme.colors
    val (picked, moved) = rememberMoved(selected)
    val haptic = LocalHapticFeedback.current
    val move = { next: T ->
        if (next != picked) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
        moved(next)
    }
    val index = options.indexOfFirst { it.value == picked }
    val at by animateFloatAsState(index.coerceAtLeast(0).toFloat(), tween(umDuration(220)), label = "thumb")
    val thumb = fillShape(label, 9.dp)
    val words = UmTheme.type.body.copy(fontSize = 12.sp, textAlign = TextAlign.Center)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    BoxWithConstraints(modifier.fillMaxWidth()) {
        // The widest weight, so that picking another does not change the layout.
        val longest = remember(options, words, density) {
            val bold = words.copy(fontWeight = FontWeight.SemiBold)
            options.flatMap { it.label.split(' ') }.maxOfOrNull { measurer.measure(it, bold, softWrap = false).size.width } ?: 0
        }
        val stacked = with(density) { longest > ((maxWidth - TRACK * 2) / options.size.coerceAtLeast(1) - SIDE * 2).toPx() }
        val track = Modifier
            .fillMaxWidth()
            .background(colors.ink1.copy(alpha = 0.05f), RoundedCornerShape(11.dp))
            .padding(TRACK)
        if (stacked) {
            Column(track.selectableGroup().semantics { contentDescription = label }) {
                options.forEach { option ->
                    val on = option.value == picked
                    val fill = if (!on) Modifier else Modifier.drawBehind {
                        drawOutline(thumb.createOutline(size, layoutDirection, this), colors.pick)
                    }
                    Part(option.label, on, words, fill.fillMaxWidth()) {
                        move(option.value)
                        onSelect(option.value)
                    }
                }
            }
        } else {
            Row(
                track
                    .drawWithCache {
                        // One outline for the size, only moved while it slides.
                        val width = size.width / options.size.coerceAtLeast(1)
                        val inset = 4.dp.toPx()
                        val outline = thumb.createOutline(Size(width, size.height - inset * 2), layoutDirection, this)
                        onDrawBehind {
                            if (index < 0) return@onDrawBehind
                            val x = if (layoutDirection == LayoutDirection.Rtl) size.width - width * (at + 1) else width * at
                            translate(x, inset) { drawOutline(outline, colors.pick) }
                        }
                    }
                    .selectableGroup()
                    .semantics { contentDescription = label },
            ) {
                options.forEach { option ->
                    Part(option.label, option.value == picked, words, Modifier.weight(1f)) {
                        move(option.value)
                        onSelect(option.value)
                    }
                }
            }
        }
    }
}

private val TRACK = 2.dp
private val SIDE = 6.dp

@Composable
private fun Part(label: String, on: Boolean, words: TextStyle, modifier: Modifier, pick: () -> Unit) {
    val colors = UmTheme.colors
    Box(
        modifier
            .heightIn(min = TOUCH)
            .selectable(on, role = Role.RadioButton, onClick = pick)
            .padding(horizontal = SIDE, vertical = 4.dp),
        Alignment.Center,
    ) {
        UmText(
            label,
            words.copy(
                color = if (on) colors.onPick else colors.ink3,
                fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium,
            ),
        )
    }
}
