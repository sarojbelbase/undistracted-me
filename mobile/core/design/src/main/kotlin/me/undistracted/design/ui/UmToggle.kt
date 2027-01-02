package me.undistracted.design.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme
import kotlin.math.roundToInt

/** The twin of Toggle.jsx: 36 x 20 with a 16 dp thumb. On paper it is an outline that gets filled in. */
@Composable
fun UmToggle(
    checked: Boolean,
    onChange: (Boolean) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val colors = UmTheme.colors
    val paper = isPaper
    val (on, move) = rememberMoved(checked)
    val at by animateFloatAsState(if (on) 1f else 0f, tween(umDuration(220)), label = "knob")
    val source = remember { MutableInteractionSource() }
    val haptic = LocalHapticFeedback.current
    val tick = { on: Boolean -> haptic.performHapticFeedback(if (on) HapticFeedbackType.ToggleOn else HapticFeedbackType.ToggleOff) }
    val track = when {
        on -> colors.pick
        paper -> Color.Transparent
        // By night ink6 is a pale grey, and the white thumb would not stand out on it.
        UmTheme.dark -> colors.ink1.copy(alpha = 0.3f)
        else -> colors.ink6
    }
    val knob = when {
        on -> colors.onPick
        paper -> colors.ink4
        else -> Color.White
    }
    val knobSize = if (paper) 12.dp else 16.dp
    Box(
        modifier
            .sizeIn(minWidth = TOUCH, minHeight = TOUCH)
            .toggleable(on, source, ripple(bounded = false), enabled, Role.Switch) {
                tick(it)
                move(it)
                onChange(it)
            }
            .semantics { contentDescription = label },
        Alignment.Center,
    ) {
        Box(
            Modifier
                .alpha(if (enabled) 1f else DISABLED_ALPHA)
                .size(36.dp, 20.dp)
                .background(track, RoundedCornerShape(10.dp))
                .let { if (paper) it.umEdge(colors.ink3, 10.dp, label) else it },
        ) {
            Box(
                Modifier
                    .offset { IntOffset((((if (paper) 4 else 2) + at * 16).dp.toPx()).roundToInt(), ((20.dp - knobSize) / 2).roundToPx()) }
                    .size(knobSize)
                    .background(knob, CircleShape),
            )
        }
    }
}
