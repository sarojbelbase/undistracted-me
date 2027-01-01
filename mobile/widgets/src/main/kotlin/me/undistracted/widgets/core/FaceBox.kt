package me.undistracted.widgets.core

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.floor

/** The type sizes a text steps down through, largest first (design.md section 8). */
object Steps {
    /** A big figure. */
    val figure: List<TextUnit> = listOf(54, 48, 40, 32, 28, 24, 22, 20).map { it.sp }
    val heading: List<TextUnit> = listOf(18, 16, 14, 13, 12).map { it.sp }
    val body: List<TextUnit> = listOf(14, 13, 12, 11).map { it.sp }
    /** Captions, row metadata and glance labels. */
    val small: List<TextUnit> = listOf(12, 11, 10).map { it.sp }
}

/** The room a face has: the whole widget, in dp. */
class FaceBox(val w: Dp, val h: Dp, val fontScale: Float, val shape: Shape) {
    constructor(w: Dp, h: Dp, fontScale: Float = 1f) : this(w, h, fontScale, shapeOf(w, h))

    /** The card's padding at this size. Never under 8 dp: the pen line lies up to 6.5 dp in. */
    val padX: Dp = when {
        w < 72.dp -> 8.dp
        shape == Shape.Tile -> 8.dp
        shape == Shape.Strip || shape == Shape.Column -> 12.dp
        else -> 16.dp
    }
    val padY: Dp = when {
        h < 72.dp -> 8.dp
        shape == Shape.Tile || shape == Shape.Strip -> 8.dp
        shape == Shape.Column -> 12.dp
        else -> 16.dp
    }

    /** What is left inside the padding. */
    val innerWidth: Dp = w - padX * 2
    val innerHeight: Dp = h - padY * 2

    /** The height of one line of text of [size], with the room Android leaves around it. */
    fun line(size: TextUnit): Dp = (size.value * fontScale * 1.4f).dp

    /** Whole rows only: how many of [rowHeight] fit in [free]. */
    fun rows(rowHeight: Dp, free: Dp): Int =
        if (rowHeight <= 0.dp) 0 else floor(free / rowHeight + 0.001f).toInt().coerceAtLeast(0)

    /** The largest of [steps] at which [text] is whole on one line. `null`: even the smallest does not fit. */
    fun fit(text: String, maxWidth: Dp, steps: List<TextUnit>, weight: Int): TextUnit? =
        steps.sortedByDescending { it.value }.firstOrNull { TextFit.width(text, it, weight, fontScale) <= maxWidth }

    /** The lines of [text] at [size], `null` when a word is too wide. */
    fun wrap(text: String, maxWidth: Dp, size: TextUnit, weight: Int): List<String>? =
        TextFit.wrap(text, maxWidth, size, weight, fontScale)
}
