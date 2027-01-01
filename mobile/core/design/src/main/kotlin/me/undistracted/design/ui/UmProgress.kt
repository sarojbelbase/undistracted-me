package me.undistracted.design.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.progressSemantics
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme

/** A bar that fills in a straight move. [progress] is 0 to 1, [label] says of what. */
@Composable
fun UmProgress(progress: Float, label: String, modifier: Modifier = Modifier) {
    val colors = UmTheme.colors
    val done = progress.coerceIn(0f, 1f)
    val shown by animateFloatAsState(done, tween(umDuration(320), easing = LinearEasing), label = "progress")
    Canvas(
        modifier.fillMaxWidth().height(8.dp).progressSemantics(done).semantics { contentDescription = label },
    ) {
        val round = CornerRadius(size.height / 2)
        drawRoundRect(colors.ink1.copy(alpha = 0.08f), cornerRadius = round)
        if (shown > 0f) {
            drawRoundRect(colors.pick, size = Size(maxOf(size.height, size.width * shown), size.height), cornerRadius = round)
        }
    }
}
