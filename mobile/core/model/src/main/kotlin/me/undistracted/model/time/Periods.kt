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
