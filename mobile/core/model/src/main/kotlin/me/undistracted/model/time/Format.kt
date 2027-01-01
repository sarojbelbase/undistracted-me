package me.undistracted.model.time

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.ZonedDateTime
import me.undistracted.model.shared.Shared

// Ports of app/data/currencies.js (formatAmount, formatMoney, moneySign), app/data/greetings.js
// (getGreeting) and app/utilities/index.js / app/widgets/dateToday/utils.js (getDateParts).

/** Nepal time is a fixed offset of +05:45 in the extension. */
val NEPAL_OFFSET: ZoneOffset = ZoneOffset.ofHoursMinutes(5, 45)

/**
 * The sign Intl shows in front of a money amount in en-US (`currencyDisplay: narrowSymbol`).
 * A currency not listed shows its code, as Intl does when it has no narrow symbol.
 */
private val NARROW_SYMBOLS: Map<String, String> = mapOf(
    "USD" to "$", "EUR" to "€", "GBP" to "£", "JPY" to "¥", "CNY" to "¥", "INR" to "₹", "CAD" to "$",
    "AUD" to "$", "CHF" to "CHF", "SGD" to "$", "HKD" to "$", "NZD" to "$", "KRW" to "₩", "BRL" to "R$",
    "MXN" to "$", "NPR" to "Rs", "PKR" to "Rs", "BDT" to "৳", "LKR" to "Rs", "THB" to "฿", "MYR" to "RM",
    "PHP" to "₱", "IDR" to "Rp", "VND" to "₫", "TWD" to "$", "SEK" to "kr", "NOK" to "kr", "DKK" to "kr",
    "PLN" to "zł", "CZK" to "Kč", "HUF" to "Ft", "RON" to "lei", "UAH" to "₴", "TRY" to "₺", "RUB" to "₽",
    "ILS" to "₪", "AED" to "AED", "SAR" to "SAR", "QAR" to "QAR", "ARS" to "$", "CLP" to "$", "COP" to "$",
    "PEN" to "PEN", "ZAR" to "R", "NGN" to "₦", "KES" to "KES", "GHS" to "GH₵", "EGP" to "E£", "MAD" to "MAD",
)

/** The number as en-US Intl writes it: grouped with commas, rounded half away from zero on its short text. */
private fun intlNumber(value: Double, min: Int, max: Int): String {
    val sign = if (value < 0) "-" else ""
    val rounded = BigDecimal(Math.abs(value).toString()).setScale(max, RoundingMode.HALF_UP).toPlainString()
    val integer = rounded.substringBefore('.')
    val fraction = rounded.substringAfter('.', "").trimEnd('0').padEnd(min, '0')
    val grouped = integer.reversed().chunked(3).joinToString(",").reversed()
    return sign + grouped + if (fraction.isEmpty()) "" else ".$fraction"
}

/** JS Number.prototype.toFixed: the exact value of the number, rounded half up. */
private fun toFixed(value: Double, digits: Int): String {
    if (Math.abs(value) >= 1e21) {
        return value.toString().replace("E", "e+").replace(".0e", "e")
    }
    return BigDecimal(value).setScale(digits, RoundingMode.HALF_UP).toPlainString()
}

/** Port of formatAmount: the symbol, a no-break space, then the number: "$ 12.5". */
fun formatAmount(amount: Double, currencyCode: String): String {
    val symbol = Shared.currencies.items.firstOrNull { it.code == currencyCode }?.symbol ?: currencyCode
    return "$symbol\u00A0" + intlNumber(amount, 0, 2)
}

/** Port of the symbol part of currencies.js: "$", "Rs". */
fun getCurrencySymbol(code: String): String = Shared.currencies.items.firstOrNull { it.code == code }?.symbol ?: code

/**
 * Port of formatMoney: "$27.15", "-Rs 2,500", "CHF 1". Whole amounts have no decimals unless [digits] asks for them.
 * A code Intl does not take (not three letters) gives the fallback "US 12.50".
 */
fun formatMoney(amount: Double, currency: String = "USD", digits: Int? = null): String {
    val min = digits ?: if (amount == Math.floor(amount) && !amount.isInfinite()) 0 else 2
    val max = digits ?: 2
    val code = currency.uppercase()
    if (code.length != 3 || !code.all { it in 'A'..'Z' }) return "$currency ${toFixed(amount, min)}"
    val symbol = NARROW_SYMBOLS[code] ?: code
    val space = if (symbol.last().isLetter()) "\u00A0" else ""
    val number = intlNumber(amount, min, max)
    return if (number.startsWith("-")) "-$symbol$space${number.substring(1)}" else "$symbol$space$number"
}

/** Port of moneySign: the sign only, "$" or "Rs". */
fun moneySign(currency: String): String = formatMoney(0.0, currency, 0).replace(Regex("[0-9\\s\u00A0]"), "")

/**
 * Port of getGreeting: the greeting for the hour [h24] (0 to 23). The one of a day is the same all day and
 * changes at local midnight of [zone].
 */
fun getGreeting(h24: Int, now: Long, zone: ZoneId): GreetingResult {
    val pools = Shared.greetings
    var matched = pools.first()
    for (slot in pools) if (h24 >= slot.from) matched = slot
    val current = Instant.ofEpochMilli(now).atZone(zone)
    val start = LocalDate.of(current.year, 1, 1).minusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
    val dayOfYear = Math.floorDiv(now - start, 86_400_000L)
    val pool = matched.greetings
    val picked = pool[(dayOfYear % pool.size).toInt()]
    return GreetingResult(from = matched.from, prefix = picked.prefix, label = picked.label)
}

/** The greeting of an hour: the hour its pool starts at, and the words. */
data class GreetingResult(val from: Int, val prefix: String, val label: String)

/** What the date of today reads as: the weekday, month, day and year, in English or Nepali. */
data class DateParts(val weekday: String, val month: String, val day: String, val year: String)

private val EN_WEEKDAYS = listOf("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
private val EN_MONTHS = listOf(
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)

/**
 * Port of getDateParts. "en" uses the zone of the phone, "ne" the Nepal time. Null for a Nepali date
 * outside the table.
 */
fun getDateParts(language: String, now: Long, zone: ZoneId): DateParts? {
    if (language == "ne") {
        val nepal = Instant.ofEpochMilli(now).atZone(NEPAL_OFFSET)
        val bs = adToBs(nepal.year, nepal.monthValue, nepal.dayOfMonth)?.split(' ') ?: return null
        return DateParts(
            weekday = EN_WEEKDAYS[nepal.dayOfWeek.value % 7],
            month = Shared.nepali.monthNames[bs[1].toInt() - 1],
            day = bs[2].toInt().toString().padStart(2, '0'),
            year = bs[0],
        )
    }
    val local: ZonedDateTime = Instant.ofEpochMilli(now).atZone(zone)
    return DateParts(
        weekday = EN_WEEKDAYS[local.dayOfWeek.value % 7],
        month = EN_MONTHS[local.monthValue - 1],
        day = local.dayOfMonth.toString().padStart(2, '0'),
        year = local.year.toString(),
    )
}
