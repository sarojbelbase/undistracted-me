package me.undistracted.model.time

import java.time.LocalDate
import me.undistracted.model.shared.Shared

// Port of app/utilities/nepaliDate.js. Bikram Sambat (BS) and Gregorian (AD) dates as text:
// "2083 9 17" for a BS date and "2027-01-01" for an AD one. Months count from 1.
// Anchor: BS 2000 Poush 17 is AD 1944-01-01.

private const val BASE_BS_YEAR = 2000
private const val BASE_BS_MONTH = 9
private const val BASE_BS_DAY = 17
private const val BASE_AD_YEAR = 1944
private const val BASE_BS_START_DAY = 16
private const val YEARS_BEFORE_TABLE_END = 57

private val DAYS_IN_MONTHS = intArrayOf(31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
private val LEAP_YEAR_DAYS_IN_MONTHS = intArrayOf(31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)

private val table: Map<Int, List<Int>> get() = Shared.nepaliMonths

/** The last AD year the BS table covers: the table ends mid April of this many years before its last BS year. */
private val maxAdYear: Int get() = table.keys.max() - YEARS_BEFORE_TABLE_END

private fun isLeapYear(year: Int) = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0

/** The BS date of an AD date as "YYYY M D", or null when it is outside the table. */
fun adToBs(adYear: Int, adMonth: Int, adDay: Int): String? {
    if (adYear < BASE_AD_YEAR || adYear > maxAdYear || adMonth !in 1..12 || adDay !in 1..31) return null

    // Days from 1944-01-01 to the date, counted as the JS does: a day past the end of a month carries over.
    var totalEnglishDays = 0
    for (year in BASE_AD_YEAR until adYear) totalEnglishDays += if (isLeapYear(year)) 366 else 365
    val monthDays = if (isLeapYear(adYear)) LEAP_YEAR_DAYS_IN_MONTHS else DAYS_IN_MONTHS
    for (m in 0 until adMonth - 1) totalEnglishDays += monthDays[m]
    totalEnglishDays += adDay

    var nepaliYear = BASE_BS_YEAR
    var nepaliMonth = BASE_BS_MONTH
    var nepaliDay = BASE_BS_START_DAY

    val startMonths = table[nepaliYear] ?: return null
    val daysRemainingInStartMonth = startMonths[nepaliMonth - 1] - nepaliDay

    if (totalEnglishDays <= daysRemainingInStartMonth) {
        return "$nepaliYear $nepaliMonth ${nepaliDay + totalEnglishDays}"
    }

    totalEnglishDays -= daysRemainingInStartMonth + 1
    nepaliMonth++
    nepaliDay = 1
    if (nepaliMonth > 12) { nepaliYear++; nepaliMonth = 1 }

    while (totalEnglishDays > 0) {
        val months = table[nepaliYear] ?: return null
        val dm = months[nepaliMonth - 1]
        if (totalEnglishDays < dm) {
            nepaliDay = 1 + totalEnglishDays
            break
        }
        totalEnglishDays -= dm
        nepaliMonth++
        if (nepaliMonth > 12) { nepaliYear++; nepaliMonth = 1 }
    }
    return "$nepaliYear $nepaliMonth $nepaliDay"
}

/** The AD date of a BS date as "YYYY-MM-DD", or null when it is not a day of the table. */
fun bsToAd(bsYear: Int, bsMonth: Int, bsDay: Int): String? {
    val years = table
    if (years[bsYear] == null || bsMonth !in 1..12 || bsDay < 1) return null
    if (bsDay > years.getValue(bsYear)[bsMonth - 1]) return null

    // Days from the anchor (BS 2000 Poush 17) to the target BS date.
    var days = 0
    var y = BASE_BS_YEAR
    var m = BASE_BS_MONTH
    var d = BASE_BS_DAY
    while (y < bsYear || (y == bsYear && m < bsMonth)) {
        days += years.getValue(y)[m - 1] - d + 1
        d = 1
        m += 1
        if (m > 12) { m = 1; y += 1 }
    }
    days += bsDay - d

    val ad = LocalDate.of(BASE_AD_YEAR, 1, 1).plusDays(days.toLong())
    return "%04d-%02d-%02d".format(ad.year, ad.monthValue, ad.dayOfMonth)
}
