package me.undistracted.model.events

import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.math.abs
import kotlin.math.ceil

// Port of app/utilities/humanizeTime.js.

data class Humanized(
    val compact: String,
    val full: String,
    val calendar: String,
    val direction: String,
    val isToday: Boolean,
    val isTomorrow: Boolean,
    val isYesterday: Boolean,
)

private class Words(val compact: String, val full: String, val calendar: String)

private val NOW_WORDS = Humanized("now", "now", "Today", "present", true, false, false)

/** [date] is `YYYY-MM-DD`, [time] `HH:MM`. */
fun humanizeTime(date: String, now: Long, zone: ZoneId, time: String = ""): Humanized =
    humanize(millis(date, time.ifEmpty { "00:00" }, zone), now, zone)

internal fun humanize(target: Double, now: Long, zone: ZoneId): Humanized {
    if (target.isNaN()) return NOW_WORDS
    val at = target.toLong()
    val to = zoned(at, zone).toLocalDate()
    val from = zoned(now, zone).toLocalDate()
    val days = ChronoUnit.DAYS.between(from, to)
    val direction = when {
        days > 0 || (days == 0L && at > now) -> "future"
        days < 0 || (days == 0L && at < now) -> "past"
        else -> return NOW_WORDS
    }
    if (direction == "future" && at <= now) return NOW_WORDS
    val words = if (direction == "future") future(at, now, zone, to, from, days) else past(at, now, to, from, days)
    return Humanized(words.compact, words.full, words.calendar, direction, days == 0L, days == 1L, days == -1L)
}

private fun months(a: LocalDate, b: LocalDate) = (a.year - b.year) * 12 + (a.monthValue - b.monthValue)

private fun count(n: Long, unit: String) = "$n $unit${if (n == 1L) "" else "s"}"

private fun future(at: Long, now: Long, zone: ZoneId, to: LocalDate, from: LocalDate, days: Long): Words {
    val calMonths = abs(months(to, from)).toLong()
    val absDays = abs(days)
    if (at - now < 86_400_000) {
        val minutes = ceil((at - now) / 60_000.0).toLong()
        val calendar = if (days == 0L) "Today" else "Tomorrow"
        return when {
            minutes < 1 -> Words("<1m", "in <1 min", calendar)
            minutes < 60 -> Words("${minutes}m", "in $minutes min", calendar)
            else -> Words("${minutes / 60}h", "in ${count(minutes / 60, "hour")}", calendar)
        }
    }
    if (days == 1L) return Words("Tomorrow", "tomorrow", "Tomorrow")
    if (absDays < 7) {
        val calendar = "${WEEKDAYS[to.dayOfWeek.value - 1].take(3)}, ${SHORT_MONTHS[to.monthValue - 1]} ${to.dayOfMonth}"
        return Words("${absDays}d", "in ${count(absDays, "day")}", calendar)
    }
    if (absDays < 14 && isNextWeek(at, now, zone)) return Words("Next Week", "next week", "Next Week")
    val nextMonth = from.withDayOfMonth(1).plusMonths(1)
    if (to >= nextMonth && to < nextMonth.plusMonths(1)) return Words("Next Month", "next month", "Next Month")
    if (to.year == from.year + 1 && calMonths >= 6) return Words("Next Year", "next year", "Next Year")
    fun later(compact: String, n: Long, unit: String) = "in ${count(n, unit)}".let { Words(compact, it, it) }
    if (absDays < 30) {
        val w = Math.round(absDays / 7.0)
        return later("${w}w", w, "week")
    }
    if (calMonths < 12) return later("${calMonths}mo", calMonths, "month")
    return later("${calMonths / 12}y", calMonths / 12, "year")
}

private fun isNextWeek(at: Long, now: Long, zone: ZoneId): Boolean {
    val today = zoned(now, zone)
    val dow = today.dayOfWeek.value % 7
    val start = today.plusDays(if (dow == 0) 7L else 7L - dow)
    return at >= start.toInstant().toEpochMilli() && at < start.plusDays(7).toInstant().toEpochMilli()
}

private fun past(at: Long, now: Long, to: LocalDate, from: LocalDate, days: Long): Words {
    val absDays = abs(days)
    val minutes = (now - at) / 60_000
    val hours = minutes / 60
    val calMonths = abs(months(to, from)).toLong()
    val calYears = abs(to.year - from.year).toLong()
    val near = if (days == 0L) "Today" else "Yesterday"
    fun ago(compact: String, n: Long, unit: String) = "${count(n, unit)} ago".let { Words(compact, it, it) }
    return when {
        minutes < 1 -> Words("just now", "just now", "Today")
        minutes < 60 -> Words("${minutes}m ago", "$minutes min ago", near)
        hours < 24 -> Words("${hours}h ago", "${count(hours, "hour")} ago", near)
        days == -1L -> Words("Yesterday", "yesterday", "Yesterday")
        absDays < 7 -> ago("${absDays}d ago", absDays, "day")
        absDays < 14 -> Words("1w ago", "last week", "last week")
        absDays < 30 -> Math.round(absDays / 7.0).let { ago("${it}w ago", it, "week") }
        calMonths == 1L -> Words("1mo ago", "last month", "last month")
        calMonths < 12 -> ago("${calMonths}mo ago", calMonths, "month")
        calYears == 1L -> Words("1y ago", "last year", "last year")
        else -> ago("${calYears}y ago", calYears, "year")
    }
}
