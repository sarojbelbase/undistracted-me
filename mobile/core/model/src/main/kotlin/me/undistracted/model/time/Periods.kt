package me.undistracted.model.time

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/** The first and the last millisecond of a period. */
data class PeriodBounds(val start: Long, val end: Long)

/**
 * Port of getPeriodBounds in app/widgets/expense/dates.js. [timeRange] is "week" (from Monday),
 * "month" or anything else for a year. [offset] counts periods from the one of [now].
 */
fun getPeriodBounds(timeRange: String, offset: Int, now: Long, zone: ZoneId): PeriodBounds {
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val first: LocalDate
    val last: LocalDate
    when (timeRange) {
        "week" -> {
            first = today.minusDays(today.dayOfWeek.value - 1L).plusWeeks(offset.toLong())
            last = first.plusDays(6)
        }
        "month" -> {
            first = today.withDayOfMonth(1).plusMonths(offset.toLong())
            last = first.withDayOfMonth(first.lengthOfMonth())
        }
        else -> {
            first = LocalDate.of(today.year + offset, 1, 1)
            last = LocalDate.of(first.year, 12, 31)
        }
    }
    return PeriodBounds(
        first.atStartOfDay(zone).toInstant().toEpochMilli(),
        last.atTime(LocalTime.of(23, 59, 59, 999_000_000)).atZone(zone).toInstant().toEpochMilli(),
    )
}

private val SHORT_DAYS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
private val SHORT_MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** Port of toLocalDateStr in app/utilities/date.js: "2027-01-01". */
fun toLocalDateStr(date: LocalDate): String = "%04d-%02d-%02d".format(date.year, date.monthValue, date.dayOfMonth)

/** The same time of day as [ts], on [day] ("YYYY-MM-DD"). A day past the end of a month rolls over, as in JS. */
fun onDay(day: String, ts: Long, zone: ZoneId): Long {
    val (y, m, d) = day.split('-').map { it.toInt() }
    val moved = Instant.ofEpochMilli(ts).atZone(zone)
    val date = LocalDate.of(y, 1, 1).plusMonths((m - 1).toLong()).plusDays((d - 1).toLong())
    return date.atTime(moved.toLocalTime()).atZone(zone).toInstant().toEpochMilli()
}

/**
 * Port of getPeriodLabel in app/widgets/expense/dates.js: "This Week", "Last Week", "Jan 4 – Jan 10",
 * "This Month", "Jan 2027", "This Year" and "2027".
 */
fun getPeriodLabel(timeRange: String, offset: Int, now: Long, zone: ZoneId): String {
    val start = Instant.ofEpochMilli(getPeriodBounds(timeRange, offset, now, zone).start).atZone(zone).toLocalDate()
    fun short(d: LocalDate) = "${SHORT_MONTHS[d.monthValue - 1]} ${d.dayOfMonth}"
    if (timeRange == "week") {
        if (offset == 0) return "This Week"
        if (offset == -1) return "Last Week"
        return "${short(start)} – ${short(start.plusDays(6))}"
    }
    if (timeRange == "month") {
        if (offset == 0) return "This Month"
        return "${SHORT_MONTHS[start.monthValue - 1]} ${start.year}"
    }
    if (offset == 0) return "This Year"
    return "${start.year}"
}

/** Port of formatDate in app/widgets/expense/dates.js: "Today", "Yesterday" or "Sat, Jan 2". */
fun formatDate(ts: Long, now: Long, zone: ZoneId): String {
    val d = Instant.ofEpochMilli(ts).atZone(zone).toLocalDate()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    if (d == today) return "Today"
    if (d == today.minusDays(1)) return "Yesterday"
    return "${SHORT_DAYS[d.dayOfWeek.value % 7]}, ${SHORT_MONTHS[d.monthValue - 1]} ${d.dayOfMonth}"
}
