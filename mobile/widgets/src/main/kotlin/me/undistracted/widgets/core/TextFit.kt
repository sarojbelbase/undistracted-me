package me.undistracted.widgets.core

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import java.text.BreakIterator

/** The most rows of a list and characters of a text a widget is sent. */
const val WIDGET_ROWS = 30
const val WIDGET_TEXT = 500

/**
 * Measures the system font, which is what a widget draws with. All sizes are in dp, so the
 * screen's density does not matter. The system never scales large sizes by more than
 * [fontScale], so an answer here is on the safe side.
 */
object TextFit {
    // Measured large, so that rounding at small sizes does not count.
    private const val ZOOM = 8f

    // The fonts of some phones are wider than the one measured here.
    private const val MARGIN = 1.05f

    private val paints = HashMap<Int, Paint>()

    private fun paint(weight: Int): Paint {
        val step = if (weight >= 700) 700 else if (weight >= 500) 500 else 400
        return paints.getOrPut(step) {
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                isLinearText = true
                // The three weights Glance has.
                typeface = when {
                    step == 500 -> Typeface.create("sans-serif-medium", Typeface.NORMAL)
                    step == 700 -> Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                    else -> Typeface.SANS_SERIF
                }
                fontFeatureSettings = "tnum"
            }
        }
    }

    /** The width of [text] on one line. */
    @Synchronized
    fun width(text: String, size: TextUnit, weight: Int, fontScale: Float): Dp {
        val paint = paint(weight)
        paint.textSize = size.value * fontScale * ZOOM
        return (paint.measureText(text) / ZOOM * MARGIN).dp
    }

    private val SPACE = Regex("""[ \t]+""")

    /**
     * [text] broken between words into lines no wider than [maxWidth]. `null` when one word
     * alone is wider: a word is never broken.
     */
    fun wrap(text: String, maxWidth: Dp, size: TextUnit, weight: Int, fontScale: Float): List<String>? {
        val lines = mutableListOf<String>()
        for (paragraph in text.split('\n')) {
            var line = ""
            for (word in paragraph.split(SPACE).filter { it.isNotEmpty() }) {
                if (width(word, size, weight, fontScale) > maxWidth) return null
                val longer = if (line.isEmpty()) word else "$line $word"
                if (width(longer, size, weight, fontScale) <= maxWidth) {
                    line = longer
                } else {
                    lines += line
                    line = word
                }
            }
            lines += line
        }
        return lines
    }

    /** A copy of at most [max] characters that ends between words, or at least between letters. */
    fun cut(text: String, max: Int = WIDGET_TEXT): String {
        if (text.length <= max) return text
        if (max <= 0) return ""
        var end = max
        while (end > max / 2 && !text[end].isWhitespace()) end--
        if (!text[end].isWhitespace()) {
            // One long run: do not split a letter from its marks.
            val letters = BreakIterator.getCharacterInstance()
            // A piece is enough to find the last border, whatever the length of the text.
            letters.setText(text.substring(0, minOf(text.length, max + 32)))
            end = if (letters.isBoundary(max)) max else letters.preceding(max)
        }
        return text.substring(0, end).trimEnd()
    }
}
