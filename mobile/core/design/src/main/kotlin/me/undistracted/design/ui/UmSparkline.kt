package me.undistracted.design.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.R
import me.undistracted.design.UmTheme
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign

/** One value of a chart: [label] "Mon", [text] the value as it is written. */
data class UmPoint(val label: String, val value: Float, val text: String)

/** A chart as one sentence for TalkBack: "Spending: Mon 10, Tue 20." */
@Composable
internal fun chartSentence(name: String, points: List<UmPoint>): String =
    if (points.isEmpty()) {
        stringResource(R.string.ui_chart_empty, name)
    } else {
        stringResource(R.string.ui_chart_sentence, name, points.joinToString(", ") { "${it.label} ${it.text}".trim() })
    }

/** The slopes of a curve that never overshoots (Steffen, as Sparkline.jsx). */
private fun slopes(x: FloatArray, y: FloatArray): FloatArray {
    val n = x.size
    val dx = FloatArray(n - 1) { x[it + 1] - x[it] }
    val s = FloatArray(n - 1) { if (dx[it] == 0f) 0f else (y[it + 1] - y[it]) / dx[it] }
    return FloatArray(n) { i ->
        when {
            i == 0 -> s[0]
            i == n - 1 -> s[n - 2]
            s[i - 1] * s[i] <= 0 -> 0f
            else -> {
                val p = (s[i - 1] * dx[i] + s[i] * dx[i - 1]) / (dx[i - 1] + dx[i])
                val theta = min(max(abs(s[i] / s[i - 1]), abs(s[i - 1] / s[i])), 3f)
                sign(s[i]) * min(abs(p), theta * min(abs(s[i - 1]), abs(s[i])))
            }
        }
    }
}

/** The twin of Sparkline.jsx: area, line and a dot at the last value. */
@Composable
fun UmSparkline(points: List<UmPoint>, name: String, modifier: Modifier = Modifier) {
    val colors = UmTheme.colors
    val accent = colors.pick
    val said = chartSentence(name, points)
    Canvas(modifier.fillMaxWidth().height(80.dp).semantics { contentDescription = said }) {
        if (points.size < 2) {
            if (points.size == 1 && points[0].value > 0) drawCircle(accent.copy(alpha = 0.6f), 3.dp.toPx())
            return@Canvas
        }
        val pad = 6.dp.toPx()
        val top = 12.dp.toPx()
        val floor = size.height - top
        val low = min(points.minOf { it.value }, 0f)
        val span = max(max(points.maxOf { it.value }, 1f) - low, 1f)
        val x = FloatArray(points.size) { pad + it * (size.width - pad * 2) / (points.size - 1) }
        val y = FloatArray(points.size) { floor - (points[it].value - low) / span * (floor - top) }
        val m = slopes(x, y)
        val line = Path().apply {
            moveTo(x[0], y[0])
            for (i in 0 until points.size - 1) {
                val third = (x[i + 1] - x[i]) / 3
                cubicTo(x[i] + third, y[i] + m[i] * third, x[i + 1] - third, y[i + 1] - m[i + 1] * third, x[i + 1], y[i + 1])
            }
        }
        val area = Path().apply {
            addPath(line)
            lineTo(x.last(), floor)
            lineTo(x.first(), floor)
            close()
        }
        drawLine(colors.ink5.copy(alpha = 0.35f), Offset(pad, floor), Offset(size.width - pad, floor), 0.5.dp.toPx())
        drawPath(area, Brush.verticalGradient(0f to accent.copy(alpha = 0.25f), 0.5f to accent.copy(alpha = 0.08f), 1f to Color.Transparent))
        drawPath(line, accent.copy(alpha = 0.85f), style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        val last = Offset(x.last(), y.last())
        drawCircle(accent.copy(alpha = 0.2f), 5.dp.toPx(), last)
        drawCircle(accent, 3.5.dp.toPx(), last)
        drawCircle(colors.cardBg, 3.5.dp.toPx(), last, style = Stroke(2.dp.toPx()))
    }
}
