package me.undistracted.model.occasions

import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import kotlin.math.max
import kotlin.math.min
import kotlinx.serialization.json.JsonObject
import me.undistracted.model.countdown.text
import me.undistracted.model.shared.Shared

// Port of app/widgets/occasions/utils.js (special days). Times are epoch milliseconds at the
// start of a day in [zone].

/** A special day (`bd`), a birthday or anniversary or something else. [json] keeps the fields this app does not know. */
data class Occasion(
    val id: String,
    val name: String,
    val type: String,
    val month: Int,
    val day: Int,
    val source: String?,
    val json: JsonObject,
) {
    companion object {
        /** `null` for an object that is no special day. */
        fun read(json: JsonObject): Occasion? {
            val id = json.text("id") ?: return null
            return Occasion(
                id = id,
                name = json.text("name").orEmpty(),
                type = json.text("type").orEmpty(),
                month = json.text("month")?.toDoubleOrNull()?.toInt() ?: 0,
                day = json.text("day")?.toDoubleOrNull()?.toInt() ?: 0,
                source = json.text("_source"),
                json = json,
            )
        }
    }
}

/** A number as JavaScript reads it in `Math.trunc(x) || 1`: no number or zero gives 1. */
private fun part(x: Double, top: Int): Int {
    val whole = if (x.isNaN()) 0.0 else if (x < 0) kotlin.math.ceil(x) else kotlin.math.floor(x)
    val value = if (whole == 0.0) 1.0 else whole
    return max(1, min(top, value.coerceIn(-1e9, 1e9).toInt()))
}

private fun startOfDay(date: LocalDate, zone: ZoneId): Long = date.atStartOfDay(zone).toInstant().toEpochMilli()

private fun localDate(ms: Long, zone: ZoneId): LocalDate = java.time.Instant.ofEpochMilli(ms).atZone(zone).toLocalDate()

/**
 * The next calendar day of a month and day: this year, or next year when it has passed. A day
 * that a month does not have is its last day, so Feb 30 is Feb 28 or 29.
 */
fun nextOccurrence(month: Double, day: Double, now: Long, zone: ZoneId): Long {
    val m = part(month, 12)
    val d = part(day, 31)
    val today = localDate(now, zone)
    fun build(year: Int): LocalDate = LocalDate.of(year, m, min(d, YearMonth.of(year, m).lengthOfMonth()))
    val thisYear = build(today.year)
    return startOfDay(if (!thisYear.isBefore(today)) thisYear else build(today.year + 1), zone)
}

/** Days from today to [date], never below zero. */
fun daysAway(date: Long, now: Long, zone: ZoneId): Long {
    val today = startOfDay(localDate(now, zone), zone)
    val target = startOfDay(localDate(date, zone), zone)
    return max(0L, Math.round((target - today).toDouble() / 86_400_000.0))
}

/** A special day with its next date and the days to it. */
data class Upcoming(val occasion: Occasion, val nextDate: Long, val daysAway: Long)

/**
 * The soonest [limit] special days. One day is kept where the same name, kind, month and day
 * come twice (a contact and a manual day).
 */
fun computeUpcoming(raw: List<Occasion>, now: Long, zone: ZoneId, limit: Int = 3): List<Upcoming> {
    val seen = HashSet<String>()
    return raw
        .map { o -> nextOccurrence(o.month.toDouble(), o.day.toDouble(), now, zone).let { Upcoming(o, it, daysAway(it, now, zone)) } }
        .filter { it.daysAway >= 0 }
        .sortedBy { it.daysAway }
        .filter { u ->
            val key = "${u.occasion.name.lowercase()}|${u.occasion.type}|${u.occasion.month}|${u.occasion.day}"
            seen.add(key)
        }
        .take(limit)
}

/** "Asha's birthday". A day somebody typed in is called what they typed, as is a name that says the occasion already. */
fun occasionTitle(name: String, type: String, source: String?): String {
    val own = source == "manual" && type == "other"
    if (own || Regex("birthday|anniversary", RegexOption.IGNORE_CASE).containsMatchIn(name)) return name
    val of = "$name${if (name.endsWith("s", ignoreCase = true)) "'" else "'s"}"
    return when (type) {
        "anniversary" -> "$of anniversary"
        "other" -> "$of special day"
        else -> "$of birthday"
    }
}

/** The word for a kind of day. An unknown kind is a birthday. */
fun typeLabel(type: String): String = when (type) {
    "anniversary" -> "Anniversary"
    "other" -> "Special day"
    else -> "Birthday"
}

/** One hue per person, from the name. The same name always gets the same color. */
fun avatarColor(name: String?): String {
    var h = 0
    for (c in (name ?: "")) h = 31 * h + c.code
    val palette = Shared.widgetColors.avatars
    return palette[(Math.abs(h.toLong()) % palette.size).toInt()]
}

/** The first letter of the name, in capitals. A name with nothing in it is "?". */
fun avatarLetter(name: String?): String = (if (name.isNullOrEmpty()) "?" else name.substring(0, 1)).uppercase()

/** "Today", "Tomorrow", else the words of humanizeTime, as "in 3 weeks". */
fun daysLabel(days: Long, now: Long, zone: ZoneId): String = when {
    days <= 0 -> "Today"
    days == 1L -> "Tomorrow"
    else -> {
        val date = localDate(now, zone).plusDays(days).toString()
        me.undistracted.model.events.humanizeTime(date, now, zone).full
    }
}

private val SHORT = java.time.format.DateTimeFormatter.ofPattern("MMM d", java.util.Locale.ENGLISH)

/** "Dec 27": the day, without a year that would only be the next one. */
fun dayLabel(month: Int, day: Int): String {
    val m = month.coerceIn(1, 12)
    return LocalDate.of(2000, m, day.coerceIn(1, YearMonth.of(2000, m).lengthOfMonth())).format(SHORT)
}
