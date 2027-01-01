package me.undistracted.model.clock

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.ceil
import kotlin.math.floor
import me.undistracted.model.shared.Shared
import me.undistracted.model.time.NEPAL_OFFSET
import me.undistracted.model.time.adToBs

// Port of app/widgets/progress/utils.js. A period is "day", "week", "month" or "year" and a
// calendar is "bs" (Bikram Sambat) or anything else (Gregorian). Times are epoch milliseconds.

private const val DOTS = 24
private const val MINUTE_MS = 60_000L
private const val DAY_MS = 86_400_000L
private const val MINUTES_PER_DAY = 24 * 60
private const val MIN_WAIT_MS = 15 * MINUTE_MS

private val AD_MONTHS = listOf(
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)

/** The share of a period that is past, in whole percent and in dots, with its label and subtitle. */
data class Progress(val percentage: Int, val filledDots: Int, val label: String, val subtitle: String?)

/** The share of a period as a fraction, before it is floored, and the subtitle. */
private class Share(val ratio: Double, val subtitle: String?)

/** Port of getProgress: the progress of [period] in [calendar] at [now] on the phone's [zone]. */
fun getProgress(period: String, calendar: String, now: Long, zone: ZoneId): Progress {
    val share = share(period, calendar, now, zone)
    val label = when (period) {
        "week" -> "Week"
        "month" -> "Month"
        "year" -> "Year"
        else -> "Day"
    }
    return Progress(
        percentage = floor(share.ratio * 100).toInt(),
        filledDots = floor(share.ratio * DOTS + 0.5).toInt(),
        label = label,
        subtitle = share.subtitle,
    )
}

/**
 * The next moment the whole percent of the progress changes, and never sooner than 15 minutes.
 * The share grows in a straight line through its period, so the moment is worked out, not polled.
 */
fun progressNextChange(period: String, calendar: String, now: Long, zone: ZoneId): Long {
    val share = share(period, calendar, now, zone)
    val nepal = nepaliNow(now)
    if (calendar == "bs" && (period == "month" || period == "year") && nepal == null) return now + MIN_WAIT_MS
    val target = (floor(share.ratio * 100) + 1) / 100.0
    val days = periodDays(period, calendar, now, zone)
    val wait = (target - share.ratio) * days * DAY_MS
    val minutes = ceil(wait / MINUTE_MS).toLong() * MINUTE_MS
    return maxOf(now + minutes, now + MIN_WAIT_MS)
}

private fun share(period: String, calendar: String, now: Long, zone: ZoneId): Share {
    val bs = calendar == "bs"
    return when (period) {
        "year" -> if (bs) yearBs(now, zone) else yearAd(now, zone)
        "month" -> if (bs) monthBs(now) else monthAd(now, zone)
        "week" -> week(calendar, now, zone)
        else -> day(calendar, now, zone)
    }
}

/** The length of the current period in days, as the share counts it. */
private fun periodDays(period: String, calendar: String, now: Long, zone: ZoneId): Double {
    val local = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val bs = calendar == "bs"
    return when (period) {
        "year" -> if (bs) bsDaysInYear(nepaliNow(now)?.year).toDouble() else local.lengthOfYear().toDouble()
        "month" -> if (bs) bsDaysInMonth(nepaliNow(now)).toDouble() else local.lengthOfMonth().toDouble()
        "week" -> 7.0
        else -> 1.0
    }
}

private fun yearAd(now: Long, zone: ZoneId): Share {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val start = LocalDate.of(local.year, 1, 1).atStartOfDay(zone).toInstant().toEpochMilli()
    val end = LocalDate.of(local.year + 1, 1, 1).atStartOfDay(zone).toInstant().toEpochMilli()
    return Share((now - start).toDouble() / (end - start).toDouble(), "${AD_MONTHS[local.monthValue - 1]} ${local.year}")
}

private fun monthAd(now: Long, zone: ZoneId): Share {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val daysInMonth = local.toLocalDate().lengthOfMonth()
    val elapsedMins = (local.dayOfMonth - 1) * MINUTES_PER_DAY + local.hour * 60 + local.minute
    return Share(
        elapsedMins.toDouble() / (daysInMonth * MINUTES_PER_DAY).toDouble(),
        "${AD_MONTHS[local.monthValue - 1]} ${local.year}",
    )
}

private fun yearBs(now: Long, zone: ZoneId): Share {
    val bs = nepaliNow(now) ?: return Share(0.0, null)
    val months = Shared.nepaliMonths[bs.year]
    var elapsedDays = 0.0
    if (months != null) for (m in 0 until bs.month - 1) elapsedDays += months[m]
    elapsedDays += (bs.day - 1) + (bs.hours * 60 + bs.minutes).toDouble() / MINUTES_PER_DAY
    return Share(elapsedDays / bsDaysInYear(bs.year).toDouble(), "${monthName(bs.month)} ${bs.year}")
}

private fun monthBs(now: Long): Share {
    val bs = nepaliNow(now) ?: return Share(0.0, null)
    val totalDays = bsDaysInMonth(bs)
    val elapsedMins = (bs.day - 1) * MINUTES_PER_DAY + bs.hours * 60 + bs.minutes
    return Share(elapsedMins.toDouble() / (totalDays * MINUTES_PER_DAY).toDouble(), "${monthName(bs.month)} ${bs.year}")
}

private fun week(calendar: String, now: Long, zone: ZoneId): Share {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val dayOfWeek = local.dayOfWeek.value - 1 // Monday is 0
    val elapsedMins = dayOfWeek * MINUTES_PER_DAY + local.hour * 60 + local.minute
    val monday = local.toLocalDate().minusDays(dayOfWeek.toLong())
    val sunday = monday.plusDays(6)
    val from = dayName(monday, calendar)
    val to = dayName(sunday, calendar)
    return Share(
        elapsedMins.toDouble() / (7 * MINUTES_PER_DAY).toDouble(),
        if (from != null && to != null) "$from to $to" else null,
    )
}

private fun day(calendar: String, now: Long, zone: ZoneId): Share {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val elapsedMins = local.hour * 60 + local.minute
    return Share(elapsedMins.toDouble() / MINUTES_PER_DAY.toDouble(), dayName(local.toLocalDate(), calendar))
}

/** "Dec 23" or "Poush 8" for a day of the phone's calendar, or `null` outside the Nepali table. */
private fun dayName(date: LocalDate, calendar: String): String? {
    if (calendar != "bs") return "${AD_MONTHS[date.monthValue - 1].take(3)} ${date.dayOfMonth}"
    val bs = adToBs(date.year, date.monthValue, date.dayOfMonth)?.split(' ')?.map { it.toInt() } ?: return null
    return "${monthName(bs[1])} ${bs[2]}"
}

/** The Bikram Sambat date of the Nepal time of [now], or `null` outside the Nepali table. */
private data class NepaliNow(val year: Int, val month: Int, val day: Int, val hours: Int, val minutes: Int)

private fun nepaliNow(now: Long): NepaliNow? {
    val nepal = Instant.ofEpochMilli(now).atZone(NEPAL_OFFSET)
    val bs = adToBs(nepal.year, nepal.monthValue, nepal.dayOfMonth)?.split(' ')?.map { it.toInt() } ?: return null
    return NepaliNow(bs[0], bs[1], bs[2], nepal.hour, nepal.minute)
}

private fun bsDaysInYear(year: Int?): Int = year?.let { Shared.nepaliMonths[it]?.sum() } ?: 365

private fun bsDaysInMonth(bs: NepaliNow?): Int {
    if (bs == null) return 30
    return Shared.nepaliMonths[bs.year]?.get(bs.month - 1) ?: 30
}

private fun monthName(month: Int): String = Shared.nepali.monthNames[month - 1]
