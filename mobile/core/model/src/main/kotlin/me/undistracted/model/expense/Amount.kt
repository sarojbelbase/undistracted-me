package me.undistracted.model.expense

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * From this many entries the person is told to export: the computer keeps the newest 500 only.
 * The phone itself never drops one.
 */
const val NEAR_LIMIT = 450

fun nearLimit(count: Int): Boolean = count >= NEAR_LIMIT

private val PLAIN_NUMBER = Regex("""\d{1,12}(\.\d*)?|\.\d+""")
private val GROUP = Regex("""\d{2,3}""")

/**
 * What was typed as an amount, in any script's digits, rounded to 2 decimals. `null` when it is no
 * amount above 0. One comma with 3 digits after it groups thousands, with 1 or 2 it is the
 * decimal sign. Several commas group thousands or lakhs.
 */
fun parseAmount(text: String): BigDecimal? {
    val typed = buildString {
        for (c in text.trim()) append(Character.digit(c, 10).let { if (it >= 0) '0' + it else c })
    }
    val number = plain(typed) ?: return null
    if (!PLAIN_NUMBER.matches(number)) return null
    return BigDecimal(number).setScale(2, RoundingMode.HALF_UP).takeIf { it.signum() > 0 }
}

/** [typed] with its commas read, or `null` when they make no sense. */
private fun plain(typed: String): String? {
    if (',' !in typed) return typed
    val dot = typed.indexOf('.')
    val groups = (if (dot < 0) typed else typed.substring(0, dot)).split(',')
    if (groups.size == 2 && dot < 0 && groups[1].length in 1..2) return "${groups[0]}.${groups[1]}"
    val grouped = groups.first().length in 1..3 &&
        groups.drop(1).all { GROUP.matches(it) } &&
        groups.last().length == 3 &&
        dot < typed.length && typed.lastIndexOf(',') < (if (dot < 0) typed.length else dot)
    return if (grouped) typed.replace(",", "") else null
}
