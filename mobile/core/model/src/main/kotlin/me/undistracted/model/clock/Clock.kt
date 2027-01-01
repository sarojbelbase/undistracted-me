package me.undistracted.model.clock

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import me.undistracted.model.shared.Shared
import me.undistracted.model.time.GreetingResult
import me.undistracted.model.time.NEPAL_OFFSET
import me.undistracted.model.time.getGreeting

// Port of app/widgets/clock/utils.js (getTimeParts, getTimeInZone) and of the clock's settings
// (app/widgets/clock/useClockFormat.js). Times are epoch milliseconds, zones are passed in.

private val WEEKDAYS = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")

/** The clock's time of day: the time, the am or pm (null for 24 h), the greeting and the weekday. */
data class ClockParts(val time: String, val period: String?, val greeting: GreetingResult, val weekday: String)

/** The time of an extra zone: the time and the am or pm (null for 24 h). */
data class ZoneTime(val time: String, val period: String?)

/**
 * The clock's settings of one widget (`ws/<id>/format` and `ws/<id>/timezones`). [format] is
 * "system", "12h" or "24h"; [timezones] are IANA ids, at most two.
 */
data class ClockSettings(val format: String, val timezones: List<String>)

/**
 * Port of the format choice of useClockFormat: "12h" is 12 hours, anything else is 24 hours. A
 * "system" value takes the phone's setting, [phone12h] true for 12 hours.
 */
fun clockFormat(value: String, phone12h: Boolean): String = when (value) {
    "12h" -> "12h"
    "24h" -> "24h"
    else -> if (phone12h) "12h" else "24h"
}

/** Port of formatTime in app/widgets/clock/utils.js: "09:05" and "AM" for 12 hours, "21:05" for 24. */
private fun formatTime(local: ZonedDateTime, format: String): Pair<String, String?> {
    val h24 = local.hour
    val minutes = local.minute.toString().padStart(2, '0')
    if (format == "24h") return h24.toString().padStart(2, '0') + ":" + minutes to null
    val period = if (h24 < 12) "AM" else "PM"
    val h12 = (h24 % 12).let { if (it == 0) 12 else it }.toString().padStart(2, '0')
    return "$h12:$minutes" to period
}

/** Port of getTimeParts: the time of [now] in [zone], with the greeting of its hour and the weekday. */
fun getTimeParts(format: String, now: Long, zone: ZoneId): ClockParts {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val (time, period) = formatTime(local, format)
    return ClockParts(
        time = time,
        period = period,
        greeting = getGreeting(local.hour, now, zone),
        weekday = WEEKDAYS[local.dayOfWeek.value - 1],
    )
}

/**
 * Port of getTimeInZone without its label (the label is the zone's name, see [zoneName]). An id
 * that is not a zone shows the time of [zone], the phone's, as the extension does.
 */
fun getTimeInZone(tz: String, format: String, now: Long, zone: ZoneId): ZoneTime {
    val target = try {
        ZoneId.of(tz)
    } catch (_: DateTimeException) {
        zone
    }
    val (time, period) = formatTime(Instant.ofEpochMilli(now).atZone(target), format)
    return ZoneTime(time, period)
}

/** The name of an IANA zone from the zone table, or the id itself when the table has none. */
fun zoneName(tz: String): String = Shared.timeZones.items.firstOrNull { it.tz == tz }?.name ?: tz

/**
 * The next moment the greeting of the clock changes: the start of the next greeting pool, or the
 * next midnight of [zone] when the greeting of the day changes. The time itself needs no timer.
 */
fun clockNextChange(now: Long, zone: ZoneId): Long {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val today = local.toLocalDate()
    var next = today.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
    for (pool in Shared.greetings) {
        val start = today.atTime(LocalTime.of(pool.from, 0)).atZone(zone).toInstant().toEpochMilli()
        val candidate = if (start > now) start else today.plusDays(1).atTime(LocalTime.of(pool.from, 0)).atZone(zone).toInstant().toEpochMilli()
        if (candidate < next) next = candidate
    }
    return next
}

/**
 * The next moment the date of today changes. "ne" changes at midnight in Nepal, "en" at midnight
 * of [zone].
 */
fun dateNextChange(language: String, now: Long, zone: ZoneId): Long {
    val tz: ZoneId = if (language == "ne") NEPAL_OFFSET else zone
    val tomorrow: LocalDate = Instant.ofEpochMilli(now).atZone(tz).toLocalDate().plusDays(1)
    return tomorrow.atStartOfDay(tz).toInstant().toEpochMilli()
}

/**
 * The language a "system" date setting takes: "ne" when the calendar of the phone is Bikram
 * Sambat, "en" otherwise. Any other value is kept.
 */
fun dateLanguage(value: String, calendarIsBs: Boolean): String = when (value) {
    "system" -> if (calendarIsBs) "ne" else "en"
    else -> value
}
