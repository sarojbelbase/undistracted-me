package me.undistracted.model.expense

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

// Port of the start functions of app/widgets/expense/dates.js. [now] is the clock in ms, [zone]
// the time zone of the device. Each returns the first (or, for endOfDay, the last) millisecond.

private fun today(now: Long, zone: ZoneId): LocalDate = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()

private fun LocalDate.startMs(zone: ZoneId): Long = atStartOfDay(zone).toInstant().toEpochMilli()

fun startOfDay(offset: Int, now: Long, zone: ZoneId): Long =
    today(now, zone).minusDays(offset.toLong()).startMs(zone)

fun endOfDay(offset: Int, now: Long, zone: ZoneId): Long =
    today(now, zone).minusDays(offset.toLong())
        .atTime(LocalTime.of(23, 59, 59, 999_000_000)).atZone(zone).toInstant().toEpochMilli()

/** The week starts on Monday for "monday", on Sunday for anything else. */
fun startOfWeek(weekStartsOn: String, now: Long, zone: ZoneId): Long {
    val date = today(now, zone)
    val off = if (weekStartsOn == "monday") date.dayOfWeek.value - 1 else date.dayOfWeek.value % 7
    return date.minusDays(off.toLong()).startMs(zone)
}

fun startOfMonth(now: Long, zone: ZoneId): Long = today(now, zone).withDayOfMonth(1).startMs(zone)

fun startOfYear(now: Long, zone: ZoneId): Long = LocalDate.of(today(now, zone).year, 1, 1).startMs(zone)

/** "month" and "year" start on their first day, anything else on the week's start. */
fun startOf(range: String, weekStartsOn: String, now: Long, zone: ZoneId): Long = when (range) {
    "month" -> startOfMonth(now, zone)
    "year" -> startOfYear(now, zone)
    else -> startOfWeek(weekStartsOn, now, zone)
}
