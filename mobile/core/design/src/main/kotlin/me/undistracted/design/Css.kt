package me.undistracted.design

import androidx.compose.ui.graphics.Color

// The few CSS values of the shared tokens that are not a plain color.

private val COLOR = Regex("""rgba?\([^()]*\)|#[0-9a-fA-F]{8}|#[0-9a-fA-F]{6}|transparent""")

/** "#aarrggbb" as the tokens write it. */
internal fun tokenColor(value: String): Color {
    require(value.length == 9 && value.startsWith('#')) { "not a token color: $value" }
    return Color(value.substring(1).toLong(16).toInt())
}

/** "#rrggbb". */
internal fun hexColor(value: String): Color = Color(("ff" + value.removePrefix("#")).toLong(16).toInt())

/** A color inside a CSS value: `rgb()`, `rgba()`, `#rrggbb` or `transparent`. Tokens are alpha first. */
internal fun cssColor(value: String): Color = when {
    value == "transparent" -> Color.Transparent
    value.startsWith("#") -> if (value.length == 9) tokenColor(value) else hexColor(value)
    else -> {
        val parts = value.substringAfter('(').substringBefore(')').split(',', ' ', '/').filter { it.isNotBlank() }
        val (r, g, b) = parts.take(3).map { it.toInt() }
        val alpha = parts.getOrNull(3)?.let { if (it.endsWith('%')) it.dropLast(1).toFloat() / 100 else it.toFloat() } ?: 1f
        Color(r, g, b, (alpha * 255 + 0.5f).toInt())
    }
}

internal data class CssGradient(val angle: Float, val colors: List<Color>, val stops: List<Float>)

private val GRADIENT = Regex("""linear-gradient\((\d+)deg,((?:[^()]|\([^()]*\))*)\)""")

/** The first `linear-gradient()` of a value. A stop without a place is spread evenly. */
internal fun cssGradient(value: String): CssGradient? {
    val match = GRADIENT.find(value) ?: return null
    val found = COLOR.findAll(match.groupValues[2]).toList()
    val places = found.mapIndexed { i, color ->
        val after = match.groupValues[2].substring(color.range.last + 1).substringBefore(',').trim()
        if (after.endsWith('%')) after.dropLast(1).toFloat() / 100 else i / (found.size - 1f)
    }
    return CssGradient(match.groupValues[1].toFloat(), found.map { cssColor(it.value) }, places)
}

/** Lengths in CSS px. */
internal data class CssShadow(val x: Float, val y: Float, val blur: Float, val spread: Float, val color: Color)

/** The outer shadows of a `box-shadow` value. Inset ones are left out. */
internal fun cssShadows(value: String): List<CssShadow> =
    if (value == "none") emptyList()
    else value.split(Regex(""",(?![^(]*\))""")).map { it.trim() }.filterNot { it.startsWith("inset") }.map { part ->
        val color = COLOR.find(part)!!
        val n = part.removeRange(color.range).trim().split(Regex("""\s+""")).map { it.removeSuffix("px").toFloat() }
        CssShadow(n[0], n[1], n.getOrElse(2) { 0f }, n.getOrElse(3) { 0f }, cssColor(color.value))
    }

/** "1rem", "10px 9px 11px 9px" or "1px" as four corners in dp (1 rem is 16), top left first. */
internal fun cssCorners(value: String): List<Float> {
    val n = value.trim().split(Regex("""\s+""")).map {
        if (it.endsWith("rem")) it.removeSuffix("rem").toFloat() * 16 else it.removeSuffix("px").toFloat()
    }
    return List(4) { n[it % n.size] }
}
