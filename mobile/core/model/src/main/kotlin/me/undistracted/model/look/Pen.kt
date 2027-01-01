package me.undistracted.model.look

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

// Port of app/pen/pen.js. Parts of it are from Looseleaf (MIT, github.com/kevintngo/looseleaf):
// mobile/core/design/licenses/Looseleaf-MIT.txt
// Every shape is one closed outline that is filled. The same seed always gives the same line.

private const val TAU = PI * 2

private fun round(v: Double): Long = floor(v + 0.5).toLong()

/** A seeded random source, 0 until 1. */
class PenRandom(seed: String) {
    private var s: Int

    init {
        var h = 0x811c9dc5.toInt()
        var i = 0
        while (i < seed.length) {
            h = (h xor seed[i].code) * 0x01000193
            i += Character.charCount(seed.codePointAt(i))
        }
        h = (h xor (h ushr 16)) * 0x85ebca6b.toInt()
        s = h xor (h ushr 13)
    }

    fun next(): Double {
        s += 0x6d2b79f5
        var t = (s xor (s ushr 15)) * (s or 1)
        t = t xor (t + (t xor (t ushr 7)) * (t or 61))
        return (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
    }

    fun range(a: Double, b: Double) = a + (b - a) * next()

    /** Near 0 most of the time, never further than 1. */
    fun near() = (next() + next() + next()) / 1.5 - 1
}

data class PenPoint(val x: Double, val y: Double)

/** A closed outline in px. */
class PenShape(val points: List<PenPoint>) {
    /** The points in tenths of a px, as the extension writes them. */
    fun path(): String {
        var x = 0L
        var y = 0L
        val d = StringBuilder()
        points.forEachIndexed { i, p ->
            val nx = round(p.x * 10)
            val ny = round(p.y * 10)
            val dx = nx - x
            val dy = ny - y
            if (i != 0 && dx == 0L && dy == 0L) return@forEachIndexed
            if (i == 0) {
                d.append('M').append(nx).append(' ').append(ny).append('l')
            } else {
                if (!(dx < 0 || d.endsWith("l"))) d.append(' ')
                d.append(dx)
                if (dy >= 0) d.append(' ')
                d.append(dy)
            }
            x = nx
            y = ny
        }
        return d.append('z').toString()
    }
}

/**
 * [width] of the nib, how far the hand [wander]s off the line, how much the width
 * changes ([press]), the part of the width the line [start]s and [end]s with and
 * the distance between two points ([step]).
 */
data class PenStyle(
    val width: Double = 1.5,
    val wander: Double = 0.45,
    val press: Double = 0.3,
    val start: Double = 0.7,
    val end: Double = 0.35,
    val step: Double = 5.0,
)

/** Smooth noise along a line, with one bump per [wave] px. */
private class Noise(random: PenRandom, length: Double, private val wave: Double) {
    private val knots = DoubleArray(ceil(length / wave).toInt() + 4) { random.next() * 2 - 1 }

    fun at(distance: Double): Double {
        val u = (distance / wave).coerceIn(0.0, (knots.size - 4).toDouble())
        val i = floor(u).toInt()
        val t = u - i
        val a = knots[i]
        val b = knots[i + 1]
        val c = knots[i + 2]
        val d = knots[i + 3]
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
    }
}

private fun walk(points: List<PenPoint>, step: Double): List<PenPoint> {
    val out = mutableListOf(points[0])
    for (i in 1 until points.size) {
        val (ax, ay) = points[i - 1]
        val (bx, by) = points[i]
        val n = max(1L, round(hypot(bx - ax, by - ay) / step)).toInt()
        for (k in 1..n) out += PenPoint(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n)
    }
    return out
}

/** One pen line along [points]. */
fun penLine(points: List<PenPoint>, random: PenRandom, style: PenStyle = PenStyle()): PenShape {
    val path = walk(points, style.step)
    val last = path.size - 1
    val at = DoubleArray(path.size)
    for (i in 1..last) at[i] = at[i - 1] + hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
    val length = if (at[last] == 0.0) 1.0 else at[last]
    val drift = Noise(random, length, 85.0)
    val shake = Noise(random, length, 24.0)
    val slow = Noise(random, length, 42.0)
    val quick = Noise(random, length, 11.0)
    val reach = style.wander * (length / 90).coerceIn(0.35, 1.0)
    val lead = min(length * 0.3, 3 + 3 * style.width)
    val left = ArrayList<PenPoint>(path.size)
    val right = ArrayList<PenPoint>(path.size)
    for (i in 0..last) {
        val a = path[max(0, i - 1)]
        val b = path[min(last, i + 1)]
        var l = hypot(b.x - a.x, b.y - a.y)
        if (l == 0.0) l = 1.0
        val nx = (b.y - a.y) / l
        val ny = (a.x - b.x) / l
        // How sharply the line turns here: the hand slows down and leaves more ink.
        val c = path[i]
        val turn = abs((c.x - a.x) * (b.y - c.y) - (c.y - a.y) * (b.x - c.x)) / (l * l)
        val off = reach * (drift.at(at[i]) + 0.35 * shake.at(at[i]))
        var half = 0.5 * style.width * (1 + style.press * (0.8 * slow.at(at[i]) + 0.35 * quick.at(at[i]) + min(1.1, turn * 5)))
        if (at[i] < lead) half *= style.start + (1 - style.start) * (at[i] / lead)
        if (length - at[i] < lead) half *= style.end + (1 - style.end) * ((length - at[i]) / lead)
        val x = c.x + nx * off
        val y = c.y + ny * off
        left += PenPoint(x + nx * half, y + ny * half)
        right += PenPoint(x - nx * half, y - ny * half)
    }
    right.reverse()
    return PenShape(left + right)
}

/**
 * A box with round corners, drawn in one go: it starts on the top edge and runs a
 * little past itself. A null [step] is chosen from the size.
 */
fun penBox(
    width: Double,
    height: Double,
    seed: String,
    inset: Double = 1.0,
    radius: Double = 8.0,
    step: Double? = null,
    style: PenStyle = PenStyle(),
): PenShape {
    val random = PenRandom(seed)
    // The line and its wander stay inside the box.
    val wander = min(style.wander, 1.2)
    val edge = inset + style.width / 2
    fun skew() = random.near() * wander * 0.7
    val x0 = edge
    val y0 = edge
    val x1 = width - edge
    val y1 = height - edge
    val corners = listOf(x1 to y0, x1 to y1, x0 to y1, x0 to y0).map { (x, y) -> PenPoint(x + skew(), y + skew()) }
    val from = x0 + (x1 - x0) * random.range(0.3, 0.62)
    val points = mutableListOf(PenPoint(from, y0 + random.near() * 0.3))
    val dirs = arrayOf(1 to 0, 0 to 1, -1 to 0, 0 to -1)
    corners.forEachIndexed { i, (cx, cy) ->
        val r = minOf(radius * random.range(0.86, 1.14), (x1 - x0) / 2.2, (y1 - y0) / 2.2)
        val (ix, iy) = dirs[i]
        val (ox, oy) = dirs[(i + 1) % 4]
        val n = max(3L, round(r / 1.6)).toInt()
        for (k in 0..n) {
            val a = (k.toDouble() / n) * (PI / 2)
            val back = r * (1 - sin(a))
            val on = r * (1 - cos(a))
            points += PenPoint(cx - ix * back + ox * on, cy - iy * back + oy * on)
        }
    }
    val past = min(width * 0.12, random.range(7.0, 14.0))
    points += PenPoint(from + past, y0 + random.range(0.2, 0.8) * wander)
    val around = 2 * (width + height)
    return penLine(points, random, style.copy(step = step ?: max(5.0, around / 190)))
}

/** A loop around something: not quite round, and the end crosses the start. */
fun penLoop(
    cx: Double,
    cy: Double,
    rx: Double,
    ry: Double,
    seed: String,
    turns: Double = 1.1,
    style: PenStyle = PenStyle(wander = 0.3, step = 2.0),
): PenShape {
    val random = PenRandom(seed)
    val from = random.range(-2.9, -1.9)
    val tilt = random.near() * 0.07
    val phase = random.next() * TAU
    val drift = random.range(-0.08, -0.03)
    val n = max(20, ceil((rx + ry) * turns * 1.6).toInt())
    val points = (0..n).map { i ->
        val t = i.toDouble() / n
        val a = from + t * turns * TAU
        val k = 1 + 0.03 * sin(2 * a + phase) + drift * (0.5 - t) * -1
        val x = cos(a) * rx * k
        val y = sin(a) * ry * k
        PenPoint(cx + x * cos(tilt) - y * sin(tilt), cy + x * sin(tilt) + y * cos(tilt))
    }
    return penLine(points, random, style)
}

/** A straight rule from left to right, with the small tilt of a hand along a ruler. */
fun penRule(
    width: Double,
    y: Double,
    seed: String,
    tilt: Double = 0.4,
    style: PenStyle = PenStyle(wander = 0.25, start = 0.5, end = 0.4),
): PenShape {
    val random = PenRandom(seed)
    val t = random.near() * tilt
    val middle = PenPoint(width / 2, y + random.near() * tilt * 0.5)
    return penLine(listOf(PenPoint(0.5, y - t), middle, PenPoint(width - 0.5, y + t)), random, style)
}

/** A line through words: quick, slightly uphill, thin at the end. */
fun penStrike(width: Double, y: Double, seed: String, style: PenStyle = PenStyle(start = 0.8, end = 0.25)): PenShape {
    val random = PenRandom(seed)
    val up = random.range(0.3, 1.0)
    val x = width * random.range(0.4, 0.6)
    val middle = PenPoint(x, y + random.near() * 0.5)
    return penLine(listOf(PenPoint(0.6, y + up), middle, PenPoint(width - 0.6, y - up)), random, style)
}

/** A tick inside a box of [size]: short down, long up, a little too long. */
fun penTick(size: Double, seed: String, nib: Double = size * 0.13): PenShape {
    val random = PenRandom(seed)
    fun j() = random.near() * size * 0.02
    val points = listOf(0.17 to 0.52, 0.29 to 0.66, 0.4 to 0.8, 0.44 to 0.76, 0.62 to 0.46, 0.9 to 0.12)
        .map { (x, y) ->
            val px = x * size + j()
            PenPoint(px, y * size + j())
        }
    val style = PenStyle(width = nib, wander = size * 0.015, press = 0.25, start = 0.7, end = 0.3, step = size / 14)
    return penLine(points, random, style)
}
