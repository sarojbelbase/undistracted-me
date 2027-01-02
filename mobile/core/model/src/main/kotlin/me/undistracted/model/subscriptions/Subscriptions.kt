package me.undistracted.model.subscriptions

import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.floor
import kotlinx.serialization.json.JsonObject
import me.undistracted.model.countdown.text
import me.undistracted.model.shared.Shared

// Port of app/widgets/subscriptions/renewalDate.js and utils.js.

/** One subscription (`sb`). [json] keeps the fields this app does not know. */
data class Subscription(
    val id: String,
    val presetId: String?,
    val name: String,
    val amount: Double,
    val currency: String,
    val cycle: String,
    val startDate: String,
    val paused: Boolean,
    val json: JsonObject,
) {
    companion object {
        /** `null` for an object that is no subscription. */
        fun read(json: JsonObject): Subscription? {
            val id = json.text("id") ?: return null
            return Subscription(
                id = id,
                presetId = json.text("presetId"),
                name = json.text("name").orEmpty(),
                amount = json.text("amount")?.toDoubleOrNull() ?: 0.0,
                currency = json.text("currency").orEmpty(),
                cycle = json.text("cycle").orEmpty(),
                startDate = json.text("startDate").orEmpty(),
                paused = json.text("paused") == "true",
                json = json,
            )
        }
    }
}

/** A billing cycle: how many units of [unit] make one step, and what it is worth in a month. */
private data class Cycle(val unit: ChronoUnit, val step: Long, val perMonth: Double)

// Same as CYCLES of app/widgets/subscriptions/constants.js. An unknown cycle is monthly.
private fun cycleOf(id: String): Cycle = when (id) {
    "weekly" -> Cycle(ChronoUnit.WEEKS, 1, 52.0 / 12.0)
    "quarterly" -> Cycle(ChronoUnit.MONTHS, 3, 1.0 / 3.0)
    "yearly" -> Cycle(ChronoUnit.YEARS, 1, 1.0 / 12.0)
    else -> Cycle(ChronoUnit.MONTHS, 1, 1.0)
}

/**
 * The next billing date on or after [today]. It counts from [anchor] every time, never from the
 * last result, so Jan 31 gives Feb 28 and then Mar 31.
 */
fun nextRenewalDate(anchor: String, cycleId: String, today: String): String {
    val c = cycleOf(cycleId)
    val base = LocalDate.parse(anchor)
    val todayDate = LocalDate.parse(today)
    if (!base.isBefore(todayDate)) return base.toString()

    fun stepped(units: Long): LocalDate = base.plus(units, c.unit)
    var k = maxOf(0L, estimateSteps(base, todayDate, c) / c.step)
    var next = stepped(k * c.step)
    while (next.isBefore(todayDate)) {
        k += 1
        next = stepped(k * c.step)
    }
    return next.toString()
}

private fun estimateSteps(base: LocalDate, today: LocalDate, c: Cycle): Long = maxOf(
    0L,
    when (c.unit) {
        ChronoUnit.WEEKS -> ChronoUnit.DAYS.between(base, today) / 7
        ChronoUnit.YEARS -> (today.year - base.year).toLong()
        else -> (today.year - base.year) * 12L + (today.monthValue - base.monthValue)
    },
)

/** What a subscription costs in a month. */
fun monthlyCost(amount: Double, cycleId: String): Double = amount * cycleOf(cycleId).perMonth

/** One sum per currency. Paused subscriptions are left out. */
data class CurrencyTotal(val currency: String, val count: Int, val month: Double, val year: Double)

private fun cents(n: Double): Double = Math.round(n * 100) / 100.0

/** What everything that runs costs, one sum per currency (there are no rates to add them with). The most used currency comes first. */
fun totalsByCurrency(subs: List<Subscription>): List<CurrencyTotal> {
    val counts = LinkedHashMap<String, Int>()
    val sums = HashMap<String, Double>()
    for (s in subs) {
        if (s.paused) continue
        counts[s.currency] = (counts[s.currency] ?: 0) + 1
        sums[s.currency] = (sums[s.currency] ?: 0.0) + monthlyCost(s.amount, s.cycle)
    }
    return counts.map { (currency, count) ->
        val month = sums.getValue(currency)
        CurrencyTotal(currency, count, cents(month), cents(month * 12))
    }.sortedByDescending { it.count }
}

/** The currencies in use, paused ones included, most used first. */
fun currenciesInUse(subs: List<Subscription>): List<String> =
    totalsByCurrency(subs.map { it.copy(paused = false) }).map { it.currency }

/** "Today", "Tomorrow", "in 5 days", "in 3 weeks", "in 5 months", "Next Year". */
fun formatIn(days: Long): String = when {
    days <= 0 -> "Today"
    days == 1L -> "Tomorrow"
    days < 14 -> "in $days days"
    days < 60 -> "in ${Math.round(days / 7.0)} weeks"
    days < 365 -> "in ${Math.round(days / 30.44)} months"
    else -> "Next Year"
}

/** The same to start a line with: "In 5 days", "Next year". */
fun billWords(days: Long): String {
    val words = formatIn(days).lowercase()
    return words.substring(0, 1).uppercase() + words.substring(1)
}

/** Same tiers as the special days chip: today, soon, near, far. */
fun chipTone(days: Long): String = when {
    days <= 0 -> "today"
    days == 1L -> "soon"
    days <= 7 -> "near"
    else -> "far"
}

/** A preset's color, or a color from the name when there is no preset. */
fun colorFor(presetId: String?, name: String): String {
    Shared.subscriptions.firstOrNull { it.id == presetId }?.let { return it.color }
    var h = 7L
    var i = 0
    while (i < name.length) {
        val cp = name.codePointAt(i)
        // A character outside the basic plane counts by its first half, as the JS does.
        val unit = if (cp >= 0x10000) Character.highSurrogate(cp).code else cp
        h = (h * 31 + unit) and 0xFFFFFFFFL
        i += Character.charCount(cp)
    }
    val palette = Shared.widgetColors.subscriptionFallback
    return palette[(h % palette.size).toInt()]
}

/** A subscription with its next bill. [next] and [daysAway] are `null` when the stored date cannot be read. */
data class Bill(val sub: Subscription, val next: LocalDate?, val daysAway: Long?)

/** Port of computeRows: those that run first, then by how near the next bill is. */
fun computeRows(subs: List<Subscription>, today: LocalDate): List<Bill> = subs
    .map { sub ->
        val next = runCatching { LocalDate.parse(nextRenewalDate(sub.startDate, sub.cycle, today.toString())) }.getOrNull()
        Bill(sub, next, next?.let { ChronoUnit.DAYS.between(today, it) })
    }
    .sortedWith(compareBy({ it.sub.paused }, { it.daysAway ?: Long.MAX_VALUE }))

/** The short word of a cycle, as in "$14/mo". An unknown cycle is monthly. */
fun cyclePer(id: String): String = when (id) {
    "weekly" -> "wk"
    "quarterly" -> "qtr"
    "yearly" -> "yr"
    else -> "mo"
}
