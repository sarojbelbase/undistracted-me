package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme

/** Bars with their names under them. [picked] is the one that means now, the others are quieter. */
@Composable
fun UmBars(points: List<UmPoint>, name: String, modifier: Modifier = Modifier, picked: Int = points.lastIndex) {
    val colors = UmTheme.colors
    val said = chartSentence(name, points)
    val high = maxOf(points.maxOfOrNull { it.value } ?: 0f, 1f)
    Row(
        modifier.fillMaxWidth().height(96.dp).clearAndSetSemantics { contentDescription = said },
        Arrangement.spacedBy(6.dp),
    ) {
        points.forEachIndexed { i, point ->
            Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.weight(1f).fillMaxWidth(), Alignment.BottomCenter) {
                    Box(
                        Modifier
                            .fillMaxWidth()
                            // A day with nothing still has its place.
                            .fillMaxHeight((point.value / high).coerceIn(0.03f, 1f))
                            .background(if (i == picked) colors.pick else colors.pick.copy(alpha = 0.35f), RoundedCornerShape(4.dp)),
                    )
                }
                UmText(point.label, UmTheme.type.micro.copy(color = colors.ink4, textAlign = TextAlign.Center))
            }
        }
    }
}
