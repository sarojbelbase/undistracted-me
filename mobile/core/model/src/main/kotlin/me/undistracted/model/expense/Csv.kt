package me.undistracted.model.expense

import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatterBuilder
import java.time.format.DateTimeParseException
import java.util.Locale
import kotlin.math.abs
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put

// Port of app/widgets/expense/csv.js.

private const val HEADER = "Date,Amount,Currency,Category,Note"

/** One line for each expense, dated as the day it is in [zone]. */
fun toCSV(expenses: List<JsonObject>, zone: ZoneId): String =
    (listOf(HEADER) + expenses.map { line(it, zone) }).joinToString("\n")

private fun line(e: JsonObject, zone: ZoneId): String {
    val createdAt = (e.getValue("createdAt") as JsonPrimitive).content.toLong()
    val day = Instant.ofEpochMilli(createdAt).atZone(zone).toLocalDate()
    val note = e["note"]?.takeUnless { it is JsonNull }?.let(::jsString).orEmpty()
    return "$day,${jsString(e["amount"])},${jsString(e["currency"])},${jsString(e["category"])},\"${note.replace("\"", "\"\"")}\""
}

/** Port of exampleCSV: three lines that show the order of the columns. */
fun exampleCSV(currency: String, now: Long, zone: ZoneId): String {
    fun row(daysAgo: Long, amount: Double, category: String, note: String) = buildJsonObject {
        put("createdAt", Instant.ofEpochMilli(now).atZone(zone).minusDays(daysAgo).toInstant().toEpochMilli())
        put("amount", amount)
        put("currency", currency)
        put("category", category)
        put("note", note)
    }
    return toCSV(
        listOf(row(0, 12.5, "food", "Lunch"), row(1, 60.0, "groceries", "Weekly shop"), row(3, 4.0, "transport", "")),
        zone,
    )
}

/** How a template string of JS shows the value. */
private fun jsString(value: JsonElement?): String = when {
    value == null -> "undefined"
    value is JsonPrimitive && !value.isString -> value.doubleOrNull?.let(::jsNumber) ?: value.content
    value is JsonPrimitive -> value.content
    else -> value.toString()
}

private fun jsNumber(d: Double): String {
    if (d == 0.0) return "0"
    if (!d.isFinite()) return d.toString()
    val exact = BigDecimal(d.toString()).stripTrailingZeros()
    if (abs(d) >= 1e-6 && abs(d) < 1e21) return exact.toPlainString()
    val digits = exact.unscaledValue().abs().toString()
    val power = digits.length - 1 - exact.scale()
    val head = if (digits.length == 1) digits else "${digits.first()}.${digits.drop(1)}"
    return (if (d < 0) "-" else "") + head + "e" + (if (power < 0) "" else "+") + power
}

/** Split one line into columns, honoring double-quoted fields. */
fun parseLine(text: String): List<String> {
    val cols = mutableListOf<String>()
    val cur = StringBuilder()
    var inQuotes = false
    var i = 0
    while (i < text.length) {
        val ch = text[i]
        if (inQuotes) {
            if (ch != '"') {
                cur.append(ch)
            } else if (text.getOrNull(i + 1) == '"') {
                cur.append('"')
                i++
            } else {
                inQuotes = false
            }
        } else if (ch == '"') {
            inQuotes = true
        } else if (ch == ',') {
            cols += cur.toString()
            cur.clear()
        } else {
            cur.append(ch)
        }
        i++
    }
    cols += cur.toString()
    return cols
}

/** [expenses] are newest first. [error] is "empty", "columns", "none" or null. */
class CsvRead(val expenses: List<JsonObject>, val error: String? = null)

/** Lines that make no sense are left out. [suffix] gives the random end of each id. */
fun readCSV(text: String, currency: String?, zone: ZoneId, suffix: () -> String): CsvRead {
    val lines = text.split('\n').filter { jsTrim(it).isNotEmpty() }
    if (lines.size < 2) return CsvRead(emptyList(), "empty")
    val header = lines[0].lowercase(Locale.ROOT)
    if ("date" !in header || "amount" !in header) return CsvRead(emptyList(), "columns")

    val read = mutableListOf<Pair<Long, JsonObject>>()
    for (l in lines.drop(1)) {
        val cols = parseLine(l).map(::jsTrim)
        if (cols.size < 4 || cols[0].isEmpty()) continue
        val amount = jsParseFloat(cols[1])
        val createdAt = readDate(cols[0], zone)
        // Unlike the extension, no "Infinity" or "1e999": no register can hold it.
        if (amount == null || !amount.isFinite() || amount <= 0 || createdAt == null) continue
        read += createdAt to buildJsonObject {
            put("id", "exp_${createdAt}_${suffix()}")
            put("amount", amount)
            cols[2].ifEmpty { currency }?.let { put("currency", it) }
            put("category", cols[3].ifEmpty { "other" })
            put("note", cols.getOrElse(4) { "" })
            put("createdAt", createdAt)
        }
    }
    if (read.isEmpty()) return CsvRead(emptyList(), "none")
    return CsvRead(read.sortedByDescending { it.first }.map { it.second })
}

private const val JS_SPACE = "\t\n\u000B\u000C\r \u00A0\u1680\u2028\u2029\u202F\u205F\u3000\uFEFF"

private fun jsTrim(s: String) = s.trim { it in JS_SPACE || it in '\u2000'..'\u200A' }

private val NUMBER_START = Regex("""^[+-]?(Infinity|(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)""")

private fun jsParseFloat(text: String): Double? = NUMBER_START.find(text)?.value?.toDouble()

private val PLAIN = Regex("""(\d{4})-(\d{1,2})-(\d{1,2})""")

private fun named(pattern: String) =
    DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern(pattern).toFormatter(Locale.ENGLISH)

private val DAY_FORMATS = listOf("M/d/uuuu", "uuuu/M/d", "MMM d, uuuu", "MMMM d, uuuu", "d MMM uuuu", "d MMMM uuuu").map(::named)

/**
 * A plain date is noon of that day here, not midnight in London, which can be the day before.
 * `new Date(text)` of JS reads many more forms than these: those a spreadsheet writes are here.
 */
private fun readDate(text: String, zone: ZoneId): Long? {
    PLAIN.matchEntire(text)?.destructured?.let { (y, m, d) ->
        val year = y.toInt().let { if (it < 100) it + 1900 else it }
        val day = LocalDate.of(year, 1, 1).plusMonths(m.toLong() - 1).plusDays(d.toLong() - 1)
        return day.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()
    }
    val readers = listOf<() -> Instant>(
        { OffsetDateTime.parse(text).toInstant() },
        { LocalDateTime.parse(text).atZone(zone).toInstant() },
    ) + DAY_FORMATS.map { format -> { LocalDate.parse(text, format).atStartOfDay(zone).toInstant() } }
    for (reader in readers) {
        try {
            return reader().toEpochMilli()
        } catch (_: DateTimeParseException) {
            // not this form, try the next
        }
    }
    return null
}
