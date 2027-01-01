package me.undistracted.model.expense

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

// Port of the totals of app/widgets/expense/dates.js (dailyTotals, monthlyTotals) and
// app/widgets/expense/useExpenses.js (inCurrency, computeSummary, computeDayComparison).
// Amounts are added as they are: nothing is converted between currencies.

/** The first millisecond of one day of a window, and what was spent on it. */
data class DayTotal(val date: Long, val value: Double)

/** The first day of one month of a window (its 15th in the extension), and what was spent in it. */
data class MonthTotal(val date: Long, val value: Double, val label: String)

data class CategoryTotal(val category: String, val total: Double)

data class Summary(val total: Double, val byCategory: List<CategoryTotal>, val count: Int)

data class DayStat(val total: Double, val count: Int)

data class DayComparison(val today: DayStat, val yesterday: DayStat, val pctChange: Double, val maxForBar: Double)

private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** Only entries in [currency] can be added together. Entries with no currency count too. */
fun inCurrency(list: List<Expense>, currency: String?): List<Expense> =
    list.filter { it.currency.isNullOrEmpty() || currency.isNullOrEmpty() || it.currency == currency }

/** The totals of the period [range] from [weekStartsOn] to [now], by category, largest first. */
fun computeSummary(
    list: List<Expense>,
    range: String,
    weekStartsOn: String,
    currency: String?,
    now: Long,
    zone: ZoneId,
): Summary {
    val since = startOf(range, weekStartsOn, now, zone)
    val filtered = inCurrency(list, currency).filter { e -> e.createdAt?.let { it >= since } == true }
    val byCat = LinkedHashMap<String, Double>()
    for (e in filtered) {
        val key = e.category ?: "undefined"
        byCat[key] = (byCat[key] ?: 0.0) + (e.amount ?: Double.NaN)
    }
    val sorted = byCat.map { (category, total) -> CategoryTotal(category, total) }.sortedByDescending { it.total }
    return Summary(
        total = sorted.fold(0.0) { s, c -> s + c.total },
        byCategory = sorted,
        count = filtered.size,
    )
}

/** Today against yesterday, for the widget's bar. Two days with nothing spent give 0 percent. */
fun computeDayComparison(rawList: List<Expense>, currency: String?, now: Long, zone: ZoneId): DayComparison {
    val list = inCurrency(rawList, currency)
    val todayStart = startOfDay(0, now, zone)
    val todayEnd = endOfDay(0, now, zone)
    val yesterdayStart = startOfDay(1, now, zone)
    val yesterdayEnd = endOfDay(1, now, zone)

    val todayItems = list.filter { inside(it, todayStart, todayEnd) }
    val yesterdayItems = list.filter { inside(it, yesterdayStart, yesterdayEnd) }
    val todayTotal = todayItems.fold(0.0) { s, e -> s + (e.amount ?: Double.NaN) }
    val yesterdayTotal = yesterdayItems.fold(0.0) { s, e -> s + (e.amount ?: Double.NaN) }

    val pctChange = when {
        yesterdayTotal > 0 -> ((todayTotal - yesterdayTotal) / yesterdayTotal) * 100
        todayTotal > 0 -> 100.0
        else -> 0.0
    }
    return DayComparison(
        today = DayStat(todayTotal, todayItems.size),
        yesterday = DayStat(yesterdayTotal, yesterdayItems.size),
        pctChange = pctChange,
        maxForBar = maxOf(todayTotal, yesterdayTotal, 1.0),
    )
}

/**
 * The spending per day from the day of [start] to [end], every day of the window even with nothing
 * spent. The days are the ones the window steps through from the time of [start].
 */
fun dailyTotals(expenses: List<Expense>, start: Long, end: Long, zone: ZoneId): List<DayTotal> {
    val map = LinkedHashMap<LocalDate, Double>()
    var d = Instant.ofEpochMilli(start).atZone(zone)
    while (d.toInstant().toEpochMilli() <= end) {
        map[d.toLocalDate()] = 0.0
        d = d.plusDays(1)
    }
    for (e in expenses) {
        val t = e.createdAt ?: continue
        if (t < start || t > end) continue
        val day = Instant.ofEpochMilli(t).atZone(zone).toLocalDate()
        if (map.containsKey(day)) map[day] = map.getValue(day) + (e.amount ?: Double.NaN)
    }
    return map.map { (day, value) -> DayTotal(day.atStartOfDay(zone).toInstant().toEpochMilli(), value) }
}

/** The spending per month from the month of [start] to the month of [end]. */
fun monthlyTotals(expenses: List<Expense>, start: Long, end: Long, zone: ZoneId): List<MonthTotal> {
    val first = Instant.ofEpochMilli(start).atZone(zone)
    val last = Instant.ofEpochMilli(end).atZone(zone)
    val map = LinkedHashMap<Pair<Int, Int>, Double>()
    for (y in first.year..last.year) {
        val mStart = if (y == first.year) first.monthValue - 1 else 0
        val mEnd = if (y == last.year) last.monthValue - 1 else 11
        for (m in mStart..mEnd) map[y to m] = 0.0
    }
    for (e in expenses) {
        val t = e.createdAt ?: continue
        val day = Instant.ofEpochMilli(t).atZone(zone)
        val key = day.year to day.monthValue - 1
        if (map.containsKey(key)) map[key] = map.getValue(key) + (e.amount ?: Double.NaN)
    }
    return map.map { (key, value) ->
        MonthTotal(LocalDate.of(key.first, key.second + 1, 15).atStartOfDay(zone).toInstant().toEpochMilli(), value, MONTHS[key.second])
    }
}

private fun inside(e: Expense, from: Long, to: Long): Boolean = e.createdAt?.let { it >= from && it <= to } == true
