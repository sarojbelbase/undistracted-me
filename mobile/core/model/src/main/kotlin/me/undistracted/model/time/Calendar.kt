package me.undistracted.model.time

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import me.undistracted.model.shared.Shared

// Port of app/widgets/calendar/utils.js: the month grid of the calendar widget and the same day in the other calendar.

private val AD_MONTH_NAMES = listOf(
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)

/** One cell of the grid. [date] is null for the cells before the first day. [adDate] is set for BS grids only. */
data class CalendarDay(val date: Int?, val isCurrent: Boolean, val adDate: String? = null, val hasAdDate: Boolean = false)

data class CalendarData(val label: String, val sublabel: String, val days: List<CalendarDay>, val year: Int, val month: Int)

/**
 * Port of buildCalendarData: the month [monthOffset] months from today of a "bs" or "ad" calendar. The Nepali
 * calendar keeps Nepal time, the English one [zone].
 */
fun buildCalendarData(calendarType: String, monthOffset: Int, now: Long, zone: ZoneId): CalendarData {
    if (calendarType == "bs") return buildBs(monthOffset, now, zone)
    return buildAd(monthOffset, now, zone)
}

private fun buildBs(monthOffset: Int, now: Long, zone: ZoneId): CalendarData {
    val today = Instant.ofEpochMilli(now).atZone(NEPAL_OFFSET).toLocalDate()
    val bs = adToBs(today.year, today.monthValue, today.dayOfMonth)!!.split(' ').map { it.toInt() }
    val (nepaliYear, nepaliMonth, nepaliDay) = bs

    val dir = if (monthOffset > 0) 1 else -1
    var targetYear = nepaliYear
    var targetMonth = nepaliMonth
    repeat(Math.abs(monthOffset)) {
        targetMonth += dir
        if (targetMonth > 12) { targetYear++; targetMonth = 1 } else if (targetMonth < 1) { targetYear--; targetMonth = 12 }
    }

    val table = Shared.nepaliMonths
    // The clamp to the known years, as the JS does for an unknown year.
    if (table[targetYear] == null) return buildCalendarData("bs", 0, now, zone)

    val daysInTargetMonth = table.getValue(targetYear)[targetMonth - 1]

    // The first day of the target month, walked from the first day of this one.
    var firstOfTarget: LocalDate = today.minusDays((nepaliDay - 1).toLong())
    var walkYear = nepaliYear
    var walkMonth = nepaliMonth
    repeat(Math.abs(monthOffset)) {
        if (dir > 0) {
            firstOfTarget = firstOfTarget.plusDays(table.getValue(walkYear)[walkMonth - 1].toLong())
            walkMonth++
            if (walkMonth > 12) { walkYear++; walkMonth = 1 }
        } else {
            walkMonth--
            if (walkMonth < 1) { walkYear--; walkMonth = 12 }
            firstOfTarget = firstOfTarget.minusDays(table.getValue(walkYear)[walkMonth - 1].toLong())
        }
    }

    val gridOffset = firstOfTarget.dayOfWeek.value % 7
    val isCurrentMonth = targetYear == nepaliYear && targetMonth == nepaliMonth
    val blanks = List(gridOffset) { CalendarDay(null, false, null, hasAdDate = true) }
    val cells = (0 until daysInTargetMonth).map { i ->
        CalendarDay(
            date = i + 1,
            isCurrent = isCurrentMonth && i + 1 == nepaliDay,
            adDate = toLocalDateStr(firstOfTarget.plusDays(i.toLong())),
            hasAdDate = true,
        )
    }
    return CalendarData(
        label = Shared.nepali.monthNames[targetMonth - 1],
        sublabel = targetYear.toString(),
        days = blanks + cells,
        year = targetYear,
        month = targetMonth,
    )
}

private fun buildAd(monthOffset: Int, now: Long, zone: ZoneId): CalendarData {
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val base = today.withDayOfMonth(1).plusMonths(monthOffset.toLong())
    val targetYear = base.year
    val targetMonth = base.monthValue
    val firstDay = base.dayOfWeek.value % 7
    val daysInMonth = base.lengthOfMonth()
    val isCurrentMonth = targetYear == today.year && targetMonth == today.monthValue
    val blanks = List(firstDay) { CalendarDay(null, false) }
    val cells = (0 until daysInMonth).map { i ->
        CalendarDay(date = i + 1, isCurrent = isCurrentMonth && i + 1 == today.dayOfMonth)
    }
    return CalendarData(
        label = AD_MONTH_NAMES[targetMonth - 1],
        sublabel = targetYear.toString(),
        days = blanks + cells,
        year = targetYear,
        month = targetMonth,
    )
}

/**
 * Port of otherDate: the same day in the other calendar, as words: "December 24, 2026" or "Poush 9, 2083".
 * Null for an AD date outside the Nepali table.
 */
fun otherDate(dateStr: String, calendarType: String): String? {
    val (y, m, d) = dateStr.split('-').map { it.toInt() }
    if (calendarType == "bs") return "${AD_MONTH_NAMES[m - 1]} $d, $y"
    val bs = adToBs(y, m, d)?.split(' ')?.map { it.toInt() } ?: return null
    return "${Shared.nepali.monthNames[bs[1] - 1]} ${bs[2]}, ${bs[0]}"
}
