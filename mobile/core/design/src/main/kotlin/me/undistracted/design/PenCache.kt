package me.undistracted.design

import android.util.LruCache
import androidx.compose.ui.graphics.Path
import me.undistracted.model.look.PenShape
import me.undistracted.model.look.PenStyle
import me.undistracted.model.look.penBox
import me.undistracted.model.look.penRule

/**
 * Pen lines already worked out. A list makes its cards and lines again and again while it
 * scrolls, and one size and seed always gives the same line. The points are kept, not the
 * paths: a path shared between two drawings showed a different paper grain in the picture
 * tests. Used from the main thread only.
 */
internal object PenCache {
    /** How many lines were worked out. For tests. */
    var made = 0
        private set

    private data class Key(val rule: Boolean, val width: Float, val height: Float, val seed: String)

    private val shapes = LruCache<Key, PenShape>(200)

    /** Where many alike things are drawn, three seeds are enough for them not to look stamped. */
    fun few(name: String, seed: String) = name + Math.floorMod(seed.hashCode(), 3)

    /** The pen line around a paper card. [width] and [height] in px. */
    fun line(width: Float, height: Float, density: Float, seed: String): Path =
        card(width, height, density, seed).toPath(density)

    /** The paper under that line: up to the middle of it. */
    fun sheet(width: Float, height: Float, density: Float, seed: String): Path =
        card(width, height, density, seed).middle(density)

    /** A ruled line [width] px long. */
    fun rule(width: Float, density: Float, seed: String): Path {
        val dp = (width / density).toDouble().coerceAtLeast(8.0)
        return get(Key(true, dp.toFloat(), 0f, seed)) { penRule(dp, 1.5, seed) }.toPath(density)
    }

    // The shape is worked out in dp, which is what a CSS px is.
    private fun card(width: Float, height: Float, density: Float, seed: String): PenShape {
        val w = width / density
        val h = height / density
        return get(Key(false, w, h, seed)) {
            penBox(w.toDouble(), h.toDouble(), seed, inset = 0.3, style = PenStyle(width = 2.5))
        }
    }

    private fun get(key: Key, make: () -> PenShape): PenShape =
        shapes.get(key) ?: make().also {
            made++
            shapes.put(key, it)
        }

    // The outline goes out along one side of the line and back along the other.
    private fun PenShape.middle(scale: Float) = Path().also { path ->
        for (i in 0 until points.size / 2) {
            val a = points[i]
            val b = points[points.lastIndex - i]
            val x = ((a.x + b.x) / 2).toFloat() * scale
            val y = ((a.y + b.y) / 2).toFloat() * scale
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
    }
}
