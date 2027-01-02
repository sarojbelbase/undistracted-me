package me.undistracted.design.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme
import me.undistracted.design.toPath
import me.undistracted.model.look.penTick

/** The twin of TaskCheck.jsx. A circle that fills with the accent; on paper a drawn square with a pen tick. */
@Composable
fun UmCheck(
    checked: Boolean,
    onChange: (Boolean) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val colors = UmTheme.colors
    val paper = isPaper
    // The short pop of a ticked box.
    val pop by animateFloatAsState(if (checked) 1f else 0.82f, tween(umDuration(160)), label = "pop")
    val source = remember { MutableInteractionSource() }
    val haptic = LocalHapticFeedback.current
    val tick = { on: Boolean -> haptic.performHapticFeedback(if (on) HapticFeedbackType.ToggleOn else HapticFeedbackType.ToggleOff) }
    Box(
        modifier
            .sizeIn(minWidth = TOUCH, minHeight = TOUCH)
            .toggleable(checked, source, ripple(bounded = false), enabled, Role.Checkbox) {
                tick(it)
                onChange(it)
            }
            .semantics { contentDescription = label },
        Alignment.Center,
    ) {
        val box = Modifier.alpha(if (enabled) 1f else DISABLED_ALPHA).scale(if (checked) pop else 1f)
        if (paper) {
            Box(box.size(18.dp).umEdge(colors.ink3, 3.dp, label), Alignment.Center) {
                if (checked) {
                    Canvas(Modifier.size(18.dp)) { drawPath(penTick(18.0, label, nib = 2.6).toPath(density), colors.accent) }
                }
            }
        } else {
            val ring = if (checked) {
                box.size(16.dp).background(colors.pick, CircleShape)
            } else {
                box.size(16.dp).border(1.5.dp, colors.ink6, CircleShape)
            }
            Box(ring, Alignment.Center) {
                if (checked) {
                    Canvas(Modifier.size(10.dp)) {
                        val u = size.width / 16
                        val mark = Path().apply {
                            moveTo(4.2f * u, 8.6f * u)
                            lineTo(6.8f * u, 11.2f * u)
                            lineTo(11.8f * u, 5.8f * u)
                        }
                        drawPath(mark, colors.onPick, style = Stroke(2.4f * u, cap = StrokeCap.Round, join = StrokeJoin.Round))
                    }
                }
            }
        }
    }
}
