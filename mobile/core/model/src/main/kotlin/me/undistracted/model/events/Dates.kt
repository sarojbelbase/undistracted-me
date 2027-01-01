package me.undistracted.model.events

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZonedDateTime

// `new Date('YYYY-MM-DDTHH:MM')` of the extension: local time, NaN for what is no date.

private val STAMP = Regex("""(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})""")

internal fun millis(date: String, time: String, zone: ZoneId): Double {
    val (y, m, d, h, min) = STAMP.matchEntire("${date}T$time")?.destructured ?: return Double.NaN
    // As the browser: a day up to 31 runs over into the next month.
    if (d.toInt() !in 1..31) return Double.NaN
    return try {
        val day = LocalDate.of(y.toInt(), m.toInt(), 1).plusDays(d.toInt() - 1L)
        LocalDateTime.of(day, java.time.LocalTime.of(h.toInt(), min.toInt()))
            .atZone(zone).toInstant().toEpochMilli().toDouble()
    } catch (_: DateTimeException) {
        Double.NaN
    }
}

internal fun zoned(ms: Long, zone: ZoneId): ZonedDateTime = Instant.ofEpochMilli(ms).atZone(zone)

internal fun day(date: String): LocalDate? = millis(date, "00:00", java.time.ZoneOffset.UTC)
    .takeUnless { it.isNaN() }
    ?.let { zoned(it.toLong(), java.time.ZoneOffset.UTC).toLocalDate() }

internal val WEEKDAYS = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
internal val SHORT_MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** "HH:MM" as hours and minutes. */
internal fun clock(time: String): Pair<Int, Int> {
    val parts = time.split(':')
    return (parts[0].toIntOrNull() ?: 0) to (parts.getOrNull(1)?.toIntOrNull() ?: 0)
}
