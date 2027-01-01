package me.undistracted.model.look

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import me.undistracted.model.shared.Shared

// Port of app/theme/retro.js and app/utilities/contrast.js. Colors are "#rrggbb" in and out.

private fun linear(c: Double): Double {
    val v = c / 255
    return if (v <= 0.04045) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
}

/** Relative luminance, 0 to 1. Channels are 0 to 255. */
fun luminance(r: Double, g: Double, b: Double): Double = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

/** The ratio between two luminances, 1 to 21. */
fun contrast(a: Double, b: Double): Double = (max(a, b) + 0.05) / (min(a, b) + 0.05)

private fun parse(hex: String) = DoubleArray(3) { hex.substring(1 + it * 2, 3 + it * 2).toInt(16).toDouble() }

private fun toHex(rgb: DoubleArray) =
    "#" + rgb.joinToString("") { floor(it + 0.5).toInt().toString(16).padStart(2, '0') }

private fun blend(a: DoubleArray, b: DoubleArray, share: Double) = DoubleArray(3) { a[it] * share + b[it] * (1 - share) }

private fun ratio(a: DoubleArray, b: DoubleArray) = contrast(luminance(a[0], a[1], a[2]), luminance(b[0], b[1], b[2]))

/** Black or white, whichever reads better on [fill]. */
fun retroInk(fill: String): String {
    val under = parse(fill)
    val black = Shared.retro.black
    val white = Shared.retro.white
    return if (ratio(parse(black), under) >= ratio(parse(white), under)) black else white
}

/** What is written on the ink itself: the other one of the two. */
fun otherInk(ink: String): String = if (ink == Shared.retro.black) Shared.retro.white else Shared.retro.black

private const val AA = 4.5

private fun shareFor(least: Double, ink: DoubleArray, under: DoubleArray, ground: DoubleArray, from: Double): Double {
    var share = from
    while (share < 1 && ratio(blend(ink, under, share), ground) < least + 0.05) share += 0.02
    return min(1.0, share)
}

/** The inks and flat steps on one block. */
data class Inks(
    val ink: String, val muted: String, val soft: String, val raised: String,
    val strong: String, val line: String, val edge: String,
)

fun inksOn(fill: String): Inks {
    val under = parse(fill)
    val inkHex = retroInk(fill)
    val ink = parse(inkHex)
    fun step(share: Double) = toHex(blend(ink, under, share))
    // Quiet text also stands on a hovered row, so it is measured there.
    val quiet = shareFor(AA, ink, under, blend(ink, under, 0.1), 0.84)
    return Inks(
        ink = inkHex,
        muted = toHex(blend(ink, under, quiet)),
        soft = step(0.08),
        raised = step(0.1),
        strong = step(0.18),
        line = step(0.24),
        // The edge of a field is no text: 3 to 1 is enough.
        edge = step(shareFor(3.0, ink, under, under, 0.5)),
    )
}

/** The same name gives the same color on every device: `sum * 31 + code point`, unsigned 32 bit. */
private fun pick(text: String): String {
    var sum = 0
    var i = 0
    while (i < text.length) {
        val cp = text.codePointAt(i)
        sum = sum * 31 + cp
        i += Character.charCount(cp)
    }
    val colors = Shared.retro.colors
    return colors[Integer.remainderUnsigned(sum, colors.size)].hex
}

/**
 * The color of a widget.
 * [chosen] is an id of the retro tiles (empty for the automatic one) and [name]
 * tells several of one type apart, a bookmark's address.
 */
fun retroFill(type: String, chosen: String? = null, name: String? = null): String {
    Shared.retro.tiles.firstOrNull { it.id == chosen }?.let { return it.hex }
    val byType = Shared.retro.byType[type]
    if (byType != null && name.isNullOrEmpty()) return Shared.retro.colors.first { it.id == byType }.hex
    return pick(name ?: type)
}
