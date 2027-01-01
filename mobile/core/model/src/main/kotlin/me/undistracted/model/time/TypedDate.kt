package me.undistracted.model.time

import java.time.LocalDate
import java.time.ZonedDateTime
import java.util.regex.Matcher
import java.util.regex.Pattern

// Port of app/utilities/typedDate.js: reads a date and a time from words ("Dec 12th 5am", "tomorrow at 17:00",
// "next Friday", "10 Poush"). readTyped is for a field that asks for a date. readTitle finds one in the name of
// something and is careful: "sun cream", "call Tom" and "top 5" only count next to a time or after "on" or "by".
// The patterns are the JS ones. Java's \b and \s are ASCII, which is the same for the text that is typed here.

/** What was read: the date and time as text ("" when not said), the spans read and the words that were read. */
data class TypedDate(
    val date: String,
    val time: String,
    val endTime: String,
    val endDate: String,
    val dated: Boolean,
    val spans: List<Pair<Int, Int>>,
    val words: String,
)

/** The options of the JS read(): [past], [clock24], [monthFirst], [want] ("datetime", "date", "time" or "day"), [skip]. */
data class TypedOptions(
    val clock24: Boolean = true,
    val past: Boolean = false,
    val monthFirst: Boolean = true,
    val want: String = "datetime",
    val title: Boolean = false,
    val skip: List<String> = emptyList(),
)

/** What a field for a date or time reads from what is typed into it. */
fun readTyped(text: String?, now: ZonedDateTime, options: TypedOptions = TypedOptions()): TypedDate? = read(text, now, options)

/** The date in the name of something. */
fun readTitle(text: String?, now: ZonedDateTime, options: TypedOptions = TypedOptions()): TypedDate? =
    read(text, now, options.copy(title = true))

/** The name without the words that were read, or all of it when nothing else is left. */
fun withoutSpans(text: String, spans: List<Pair<Int, Int>>): String {
    var rest = text
    for ((from, to) in spans.reversed()) rest = rest.take(from) + " " + rest.drop(to)
    rest = rest.replace(Regex("\\(\\s*\\)|\\[\\s*\\]"), " ")
        .replace(Regex("\\s+"), " ")
        .replace(Regex("\\s+([,.;:!?)])"), "$1")
        .replace(Regex("^[\\s,;:–-]+|[\\s,;:–-]+$"), "")
    return rest.ifEmpty { text.trim() }
}

// ── Matching helpers ─────────────────────────────────────────────────────────

private interface Range {
    val from: Int
    val to: Int
}

/** A match of a pattern: its span, its text and its named groups. */
private class M(override val from: Int, override val to: Int, val text: String, private val groups: Map<String, String?>) : Range {
    operator fun get(name: String): String? = groups[name]
}

private fun pat(source: String, ignoreCase: Boolean = false): Pattern =
    Pattern.compile(source, if (ignoreCase) Pattern.CASE_INSENSITIVE or Pattern.UNICODE_CASE else 0)

private fun Matcher.toM(p: Pattern): M =
    M(start(), end(), group(), p.namedGroups().keys.associateWith { group(it) })

private fun scan(p: Pattern, s: String): List<M> {
    val m = p.matcher(s)
    val out = ArrayList<M>()
    while (m.find()) out += m.toM(p)
    return out
}

private fun firstM(p: Pattern, s: String): M? {
    val m = p.matcher(s)
    return if (m.find()) m.toM(p) else null
}

private fun overlap(a: Range, b: Range) = a.from < b.to && b.from < a.to

private fun overlapAt(af: Int, at: Int, bf: Int, bt: Int) = af < bt && bf < at

/** Whole words only: Devanagari is not \b, and "Friday's" is not a day. */
private fun words(source: String) = pat(
    """(?<![\p{L}\p{M}\p{N}/.:-])$source(?![\p{L}\p{M}\p{N}]|['’]\p{L}|[/:.-]\d)""",
    ignoreCase = true,
)

private fun any(list: List<String>) = list.joinToString("|", "(?:", ")") { "(?:$it)" }

private fun indexOf(list: List<String>, word: String): Int =
    list.indexOfFirst { pat("^(?:$it)$", ignoreCase = true).matcher(word).matches() }


/** The Devanagari digits as ASCII digits. */
private fun latin(text: String): String = buildString {
    for (c in text) append(if (c in '\u0966'..'\u096F') '0' + (c - '\u0966') else c)
}

// ── Words ────────────────────────────────────────────────────────────────────

private val MONTHS = listOf(
    "jan(?:uary)?", "feb(?:ruary)?", "mar(?:ch)?", "apr(?:il)?", "may", "june?", "july?", "aug(?:ust)?",
    "sept?(?:ember)?", "oct(?:ober)?", "nov(?:ember)?", "dec(?:ember)?",
)
private val DAYS = listOf(
    "sun(?:day)?", "mon(?:day)?", "tue(?:s(?:day)?)?", "wed(?:nesday)?", "thu(?:r(?:s(?:day)?)?)?",
    "fri(?:day)?", "sat(?:urday)?",
)
private val NEPALI_MONTHS = listOf(
    "baish?akh|बैशाख|वैशाख", "jesth?a|jeth|जेठ|ज्येष्ठ", "ash?adh|as[ao]r|असार|आषाढ", "sh?rawan|saun|साउन|श्रावण",
    "bhadra|bhadau|भदौ|भाद्र", "ash?win|asoj|असोज|आश्विन", "karti[ck]|कात्तिक|कार्तिक", "mangsh?ir|मंसिर|मङ्सिर",
    "poush|push|पुस|पुष|पौष", "magh|माघ", "ph?algun|fagun|फागुन|फाल्गुन", "chaitra|chait|चैत्र|चैत",
)
private val COUNT = listOf("an?", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
private const val UNITS = "min(?:ute)?s?|hours?|hrs?|days?|weeks?|months?|years?"
private val PARTS = mapOf("morning" to "09:00", "afternoon" to "12:00", "evening" to "19:00", "night" to "22:00")

private val MONTH = any(MONTHS)
private val DAY = any(DAYS)
private val NEPALI = any(NEPALI_MONTHS)
private val NUMBER = "(?:\\d{1,3}|${any(COUNT)})"
private const val NTH = "(?:st|nd|rd|th)"
private const val YEAR = "(?:19|20|21)\\d\\d"

private val RELATIVE = mapOf(
    "today" to 0, "tod" to 0, "आज" to 0, "tomorrow" to 1, "tom" to 1, "tmr" to 1, "tmrw" to 1, "भोलि" to 1,
    "पर्सि" to 2, "yesterday" to -1, "हिजो" to -1,
)

// ── Days ─────────────────────────────────────────────────────────────────────

/** A day, and a time when the words say one. */
private class Reading(val date: LocalDate, val time: String? = null)

/** How far a day counts in a title: always, only next to a time ([NEAR]), only with a time ([TIMED]), or never. */
private enum class Sense { YES, NEAR, TIMED, NEVER, NO }

private class At(val now: ZonedDateTime, val today: LocalDate, val past: Boolean, val monthFirst: Boolean)

private fun day(y: Int, m: Int, d: Int): LocalDate? = try {
    LocalDate.of(y, m, d)
} catch (e: java.time.DateTimeException) {
    null
}

/** The same day of the month in another month, or its last one. */
private fun plusMonths(date: LocalDate, months: Int): LocalDate {
    val first = LocalDate.of(date.year, date.monthValue, 1).plusMonths(months.toLong())
    return first.withDayOfMonth(minOf(date.dayOfMonth, first.lengthOfMonth()))
}

/** The same day of the month [months] after today's month, or null when it is not a day. */
private fun wrap(today: LocalDate, months: Int, d: Int): LocalDate? {
    val first = LocalDate.of(today.year, today.monthValue, 1).plusMonths(months.toLong())
    return day(first.year, first.monthValue, d)
}

/** The first of make(0), make(1), ... that is not over; with past the last one that has begun. */
private fun nearest(make: (Int) -> LocalDate?, at: At, tries: Int = 9): LocalDate? {
    for (i in 0 until tries) {
        val date = make(if (at.past) -i else i) ?: continue
        val ok = if (at.past) !date.isAfter(at.today) else !date.isBefore(at.today)
        if (ok) return date
    }
    return null
}

private fun inYear(m: Int, d: Int, y: String?, at: At): LocalDate? =
    if (!y.isNullOrEmpty()) day(y.toInt(), m, d) else nearest({ i -> day(at.today.year + i, m, d) }, at)

private fun nepali(m: Int, d: Int, y: String?, at: At): LocalDate? {
    val make = { year: Int -> bsToAd(year, m, d)?.let { LocalDate.parse(it) } }
    if (!y.isNullOrEmpty()) return make(y.toInt())
    val year = adToBs(at.today.year, at.today.monthValue, at.today.dayOfMonth)?.substringBefore(' ')?.toInt() ?: 0
    return if (year != 0) nearest({ i -> make(year + i) }, at) else null
}

/** 3/4 is April 3 or March 4: as the language writes it, unless only one can be. */
private fun inNumbers(a: Int, b: Int, y: String?, at: At, dots: Boolean): LocalDate? {
    val (m, d) = if (b > 12 || (a <= 12 && !dots && at.monthFirst)) a to b else b to a
    val full = if (y.isNullOrEmpty()) y else if (y.length == 2) "20$y" else y
    return inYear(m, d, full, at)
}

private fun weekday(which: String, word: String, at: At): LocalDate {
    val today = at.today
    val dow = today.dayOfWeek.value % 7
    val to = (indexOf(DAYS, word) - dow + 7) % 7
    if (pat("last", true).matcher(which).find() || (at.past && which.isEmpty())) return today.plusDays((to - 7).toLong())
    if (pat("this", true).matcher(which).find()) return today.plusDays(to.toLong())
    // The one in the week after this one, which begins on Monday.
    if (pat("next", true).matcher(which).find()) return today.plusDays((to + if (to > (7 - dow) % 7) 0 else 7).toLong())
    return today.plusDays((if (to == 0) 7 else to).toLong())
}

private fun count(word: String): Int = if (word[0].isDigit()) word.toInt() else maxOf(1, indexOf(COUNT, word))

private val MIN_OR_HOUR_UNIT = pat("^m(?:in|$)|^h", ignoreCase = true)
private val HOUR_UNIT = pat("^h", ignoreCase = true)
private val DAY_UNIT = pat("^d", ignoreCase = true)
private val WEEK_UNIT = pat("^w", ignoreCase = true)
private val YEAR_UNIT = pat("^y", ignoreCase = true)

private fun later(n: String, unit: String, at: At): Reading {
    val amount = count(n)
    if (MIN_OR_HOUR_UNIT.matcher(unit).find()) {
        val minutes = amount * (if (HOUR_UNIT.matcher(unit).find()) 60 else 1)
        val moment = at.now.toInstant().plusMillis(minutes * 60_000L).atZone(at.now.zone)
        return Reading(moment.toLocalDate(), clock(moment.hour, moment.minute))
    }
    return when {
        DAY_UNIT.matcher(unit).find() -> Reading(at.today.plusDays(amount.toLong()))
        WEEK_UNIT.matcher(unit).find() -> Reading(at.today.plusDays(amount * 7L))
        else -> Reading(plusMonths(at.today, amount * (if (YEAR_UNIT.matcher(unit).find()) 12 else 1)))
    }
}

private fun clock(h: Int, m: Int) = "%02d:%02d".format(h, m)

private fun LocalDate?.reading(): Reading? = this?.let { Reading(it) }

private val TM_START = pat("^tm", ignoreCase = true)
private val DAY_END = pat("day$", ignoreCase = true)
private val MAY_MAR = pat("^(?:may|mar|march)$", ignoreCase = true)
private val CAPITAL = pat("^\\p{Lu}")
private val DATE_TAIL = pat("\\d(?:st|nd|rd|th)", ignoreCase = true)
private val PUSH = pat("^push$", ignoreCase = true)

/** Words that are a month in a title only when written with a capital or with "1st" and the like. */
private fun isWord(name: String): (M) -> Sense = { m ->
    val counts = !MAY_MAR.matcher(m[name] ?: "").matches() ||
        CAPITAL.matcher(m[name] ?: "").find() || DATE_TAIL.matcher(m.text).find()
    if (counts) Sense.YES else Sense.NO
}

private fun notPush(m: M): Sense = if (PUSH.matcher(m["month"] ?: "").matches()) Sense.NO else Sense.YES

private fun dayCareful(m: M): Sense = if (DAY_END.matcher(m["name"] ?: "").find()) Sense.YES else Sense.NEAR

private fun tmCareful(m: M): Sense = if (TM_START.matcher(m.text).find()) Sense.YES else Sense.TIMED

private class Rule(val pattern: Pattern, val careful: (M) -> Sense = { Sense.YES }, val read: (M, At) -> Reading?)

private val NEVER: (M) -> Sense = { Sense.NEVER }
private val NEAR: (M) -> Sense = { Sense.NEAR }

/** Every way to write a day, in the order of the JS list. */
private val DATES: List<Rule> = listOf(
    Rule(words("""(?<y>$YEAR)[-/.](?<m>\d{1,2})[-/.](?<d>\d{1,2})""")) { m, _ ->
        day(m["y"]!!.toInt(), m["m"]!!.toInt(), m["d"]!!.toInt()).reading()
    },
    Rule(words("""(?<a>\d{1,2})(?<sign>[-/.])(?<b>\d{1,2})\k<sign>(?<y>\d{4}|\d\d)""")) { m, at ->
        inNumbers(m["a"]!!.toInt(), m["b"]!!.toInt(), m["y"], at, dots = m["sign"] != "/").reading()
    },
    Rule(words("""(?<a>\d{1,2})/(?<b>\d{1,2})"""), NEAR) { m, at ->
        inNumbers(m["a"]!!.toInt(), m["b"]!!.toInt(), null, at, dots = false).reading()
    },
    Rule(words("""(?<month>$MONTH)[.,]?\s*(?:the\s+)?(?<d>\d{1,2})$NTH?(?:,?\s+(?<y>$YEAR))?"""), isWord("month")) { m, at ->
        inYear(indexOf(MONTHS, m["month"]!!) + 1, m["d"]!!.toInt(), m["y"], at).reading()
    },
    Rule(words("""(?<d>\d{1,2})$NTH?(?:\s+of)?\s*(?<month>$MONTH)\.?(?:,?\s+(?<y>$YEAR))?"""), isWord("month")) { m, at ->
        inYear(indexOf(MONTHS, m["month"]!!) + 1, m["d"]!!.toInt(), m["y"], at).reading()
    },
    Rule(words("""(?<month>$NEPALI)[.,]?\s*(?<d>\d{1,2})(?:\s*(?:gate|गते))?(?:,?\s+(?<y>20\d\d|2100))?"""), ::notPush) { m, at ->
        nepali(indexOf(NEPALI_MONTHS, m["month"]!!) + 1, m["d"]!!.toInt(), m["y"], at).reading()
    },
    Rule(words("""(?:(?<y>20\d\d|2100)\s+)?(?<d>\d{1,2})(?:\s*(?:gate|गते))?\s*(?<month>$NEPALI)"""), ::notPush) { m, at ->
        nepali(indexOf(NEPALI_MONTHS, m["month"]!!) + 1, m["d"]!!.toInt(), m["y"], at).reading()
    },
    Rule(words("""(?:the\s+)?day\s+after\s+tomorrow""")) { _, at -> at.today.plusDays(2).reading() },
    Rule(words("""(?:the\s+)?day\s+before\s+yesterday"""), NEVER) { _, at -> at.today.plusDays(-2).reading() },
    Rule(words("""(?:in\s+|\+)(?<n>$NUMBER)\s*(?<unit>$UNITS)""")) { m, at -> later(m["n"]!!, m["unit"]!!, at) },
    Rule(words("""(?<n>$NUMBER)\s+(?<unit>$UNITS)\s+from\s+(?:now|today)""")) { m, at -> later(m["n"]!!, m["unit"]!!, at) },
    Rule(words("""next\s+week""")) { _, at ->
        val dow = at.today.dayOfWeek.value % 7
        at.today.plusDays((((8 - dow) % 7).let { if (it == 0) 7 else it }).toLong()).reading()
    },
    Rule(words("""next\s+month""")) { _, at -> at.today.withDayOfMonth(1).plusMonths(1).reading() },
    Rule(words("""next\s+year""")) { _, at -> LocalDate.of(at.today.year + 1, 1, 1).reading() },
    Rule(words("""next\s+weekend""")) { _, at ->
        val dow = at.today.dayOfWeek.value % 7
        at.today.plusDays((6 - ((dow + 6) % 7) + 6).toLong()).reading()
    },
    Rule(words("""this\s+weekend""")) { _, at ->
        val dow = at.today.dayOfWeek.value % 7
        (if (dow == 0) at.today else at.today.plusDays((6 - dow).toLong())).reading()
    },
    Rule(words("""(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?month""")) { _, at ->
        at.today.withDayOfMonth(at.today.lengthOfMonth()).reading()
    },
    Rule(words("""(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?year""")) { _, at -> LocalDate.of(at.today.year, 12, 31).reading() },
    Rule(words("""(?<which>next|this|last)\s+(?<name>$DAY)\.?""")) { m, at -> weekday(m["which"]!!, m["name"]!!, at).reading() },
    Rule(words("""(?<name>$DAY)\.?"""), ::dayCareful) { m, at -> weekday("", m["name"]!!, at).reading() },
    Rule(words("""(?<name>today|tomorrow|आज|भोलि|पर्सि)""")) { m, at ->
        at.today.plusDays(RELATIVE.getValue(m["name"]!!.lowercase()).toLong()).reading()
    },
    Rule(words("""(?<name>tmrw?|tom|tod)"""), ::tmCareful) { m, at ->
        at.today.plusDays(RELATIVE.getValue(m["name"]!!.lowercase()).toLong()).reading()
    },
    Rule(words("""(?<name>yesterday|हिजो)"""), NEVER) { _, at -> at.today.plusDays(-1).reading() },
    Rule(words("""tonight""")) { _, at -> Reading(at.today, "20:00") },
    Rule(words("""this\s+(?<part>morning|afternoon|evening)""")) { m, at ->
        Reading(at.today, PARTS.getValue(m["part"]!!.lowercase()))
    },
    Rule(words("""(?:the\s+)?(?<d>\d{1,2})$NTH"""), NEAR) { m, at ->
        val d = m["d"]!!.toInt()
        nearest({ i -> wrap(at.today, i, d) }, at).reading()
    },
)

// ── Times ────────────────────────────────────────────────────────────────────

private val TIME = """(?:(?<h>\d{1,2})(?:[:.](?<m>[0-5]\d))?\s*(?<half>[ap])(?:\.?m\.?)(?!\w)|(?<h2>\d{1,2})[:.](?<m2>[0-5]\d)|(?<noon>noon|midday|midnight)|(?<h3>\d{1,2})(?:\s?o['’]?clock)?)"""

/** The time pattern with its group names marked as the start ("s") or the end ("e") of a range. */
private fun timeWith(prefix: String) = TIME.replace("(?<", "(?<$prefix")

private val TIMES: Pattern = pat(
    """(?<![\p{L}\p{M}\p{N}/.:$€£-])(?:from\s+)?${timeWith("s")}(?:\s*(?:-|–|to|till?|until)\s*${timeWith("e")})?(?![\p{L}\p{M}\p{N}%]|[/:.-]\d)""",
    ignoreCase = true,
)

private val CLOCK_WORD = pat("clock", ignoreCase = true)
private val DOTTED = pat("^\\D*\\d{1,2}\\.")
private val FROM_START = pat("^from\\s", ignoreCase = true)

/** One time of a match: hour, minute and "a" or "p" when the words say so. */
private class Part(val h: Int, val m: Int, var half: String?, val exact: Boolean)

private data class Clock24(val h: Int, val m: Int) {
    val minutes: Int get() = h * 60 + m
}

private fun partOf(m: M, prefix: String): Part? {
    fun g(key: String) = m["$prefix$key"]
    if (g("noon") != null) {
        val h = if (pat("night", true).matcher(g("noon")!!).find()) 0 else 12
        return Part(h, 0, null, exact = true)
    }
    val h = g("h") ?: g("h2") ?: g("h3") ?: return null
    val half = g("half")?.lowercase()
    val minute = (g("m") ?: g("m2") ?: "0").toInt()
    return Part(h.toInt(), minute, half, exact = h.length == 2 && (h[0] == '0' || h.toInt() > 12))
}

private fun settle(p: Part, clock24: Boolean): Clock24? {
    if (p.h > 23) return null
    val half = p.half
    if (!half.isNullOrEmpty()) {
        if (p.h == 0 || p.h > 12) return if (p.h > 12 && half == "p") Clock24(p.h, p.m) else null
        return Clock24(p.h % 12 + if (half == "p") 12 else 0, p.m)
    }
    if (p.exact || clock24 || p.h == 0 || p.h > 12) return Clock24(p.h, p.m)
    return Clock24(if (p.h < 7) p.h + 12 else p.h, p.m)
}

private class TimeRead(val time: String, val endTime: String)

/** The time of a match, and the end of a range: "5 to 6pm" is the afternoon twice, "11 to 1pm" is not. */
private fun readTimes(m: M, clock24: Boolean): TimeRead? {
    val start = partOf(m, "s") ?: return null
    val end = partOf(m, "e")
    if (end?.half != null && start.half == null && !start.exact) {
        start.half = end.half
        val a = settle(start, clock24)
        val b = settle(end, clock24)
        if (a != null && b != null && a.minutes >= b.minutes) start.half = if (end.half == "p") "a" else "p"
    }
    val from = settle(start, clock24) ?: return null
    if (end == null) return TimeRead(clock(from.h, from.m), "")
    var to = settle(end, clock24) ?: return null
    if (end.half == null && !end.exact && to.minutes <= from.minutes && to.h < 12) to = Clock24(to.h + 12, to.m)
    return TimeRead(clock(from.h, from.m), clock(to.h, to.m))
}

private class TimeHit(
    override var from: Int,
    override var to: Int,
    val m: M,
    val bare: Boolean,
    val dotted: Boolean,
    val time: String,
    val endTime: String,
) : Range

private class DayHit(
    override var from: Int,
    override var to: Int,
    val m: M?,
    val sense: Sense,
    val date: LocalDate,
    val time: String?,
) : Range

/** A number alone is a time only where one is expected. */
private fun isBare(m: M): Boolean =
    m["sh3"] != null && !CLOCK_WORD.matcher(m.text).find() && m["ehalf"] == null && m["em2"] == null && m["enoon"] == null

private fun isDotted(m: M): Boolean = m["sm2"] != null && m["shalf"] == null && DOTTED.matcher(m.text).find()

// ── Both together ────────────────────────────────────────────────────────────

private val JOIN = pat("^(?:[\\s,]|\\b(?:at|on|from|in\\s+the|the)\\b|@|[-–](?=\\s))*$", ignoreCase = true)
private val LEAD_DATE = pat("""(?<![\p{L}\p{M}\p{N}])(?:(?:due|on|by|for|until|till)\s+)+(?:the\s+)?$""", ignoreCase = true)
private val LEAD_TIME = pat("""(?:(?<![\p{L}\p{M}\p{N}])(?:at|by|from|until|till)\s+|@\s*)$""", ignoreCase = true)
private val DAY_BEFORE = pat("""(?<![\p{L}\p{M}\p{N}])$DAY[.,]*\s+$""", ignoreCase = true)
private val PART_AFTER = pat("""^\s*,?\s*(?:in\s+the\s+|at\s+)?(?<p>morning|afternoon|evening|night)(?![\p{L}\p{M}\p{N}])""", ignoreCase = true)
private val ALONE = pat("^\\s*(?<n>\\d{1,2})\\s*$")

private fun touching(text: String, a: Range, b: Range): Boolean =
    if (a.to <= b.from) JOIN.matcher(text.substring(a.to, b.from)).find()
    else JOIN.matcher(text.substring(b.to, a.from)).find()

private fun read(raw: String?, now: ZonedDateTime, o: TypedOptions): TypedDate? {
    if (raw.isNullOrEmpty() || raw.length > 300) return null
    val text = latin(raw)
    val at = At(now, now.toLocalDate(), o.past, o.monthFirst)
    val wantsTime = o.want == "datetime" || o.want == "time"

    // What is to stay words is not read, and no part of it either.
    val lower = text.lowercase()
    val blocked = o.skip.flatMap { scan(words(Pattern.quote(latin(it))), lower) }
    fun free(s: Range) = blocked.none { overlap(s, it) }

    // Every day in the text; a longer way to read the same words wins.
    val days = ArrayList<DayHit>()
    if (o.want != "time" || o.title) {
        for (rule in DATES) {
            for (found in scan(rule.pattern, text)) {
                if (!free(found) || days.any { overlap(found, it) }) continue
                val sense = if (o.title) rule.careful(found) else Sense.YES
                val value = if (sense != Sense.NO && sense != Sense.NEVER) rule.read(found, at) else null
                if (value != null) days += DayHit(found.from, found.to, found, sense, value.date, value.time)
            }
        }
    }
    days.sortBy { it.from }
    for (one in days) {
        val before = firstM(DAY_BEFORE, text.substring(0, one.from)) ?: continue
        val blockedBy = days.any { other ->
            other !== one && overlapAt(before.from, one.from, other.from, other.to) &&
                other.to - other.from > before.text.trim().length + 1
        }
        if (!blockedBy) one.from = before.from
    }

    fun inside(s: Range) = days.any { overlap(s, it) }
    val hours = scan(TIMES, text)
        .filter { !inside(it) && free(it) }
        .mapNotNull { t ->
            readTimes(t, o.clock24)?.let { TimeHit(t.from, t.to, t, isBare(t), isDotted(t), it.time, it.endTime) }
        }
    fun said(t: TimeHit) = LEAD_TIME.matcher(text.substring(0, t.from)).find() || FROM_START.matcher(t.m.text).find()

    fun pairOf(d: DayHit): TimeHit? {
        val near = hours.filter { touching(text, it, d) }
        val sure = hours.filter { !it.bare && !it.dotted }
        return near.firstOrNull { it.from > d.from && (!it.bare || !o.title || said(it)) }
            ?: near.firstOrNull { !it.bare || said(it) }
            ?: (if (o.title) sure.lastOrNull() else hours.firstOrNull())
    }

    fun result(d: DayHit?, t: TimeHit?): TypedDate? {
        val spans = ArrayList<IntArray>()
        var time = t?.time ?: ""
        val endTime = t?.endTime ?: ""
        if (d != null) {
            val lead = firstM(LEAD_DATE, text.substring(0, d.from))
            val span = intArrayOf(lead?.from ?: d.from, d.to)
            val part = if (t == null && wantsTime) firstM(PART_AFTER, text.substring(d.to)) else null
            if (part != null) {
                time = PARTS.getValue(part["p"]!!.lowercase())
                span[1] += part.text.length
            } else if (t == null && wantsTime) {
                time = d.time ?: ""
            }
            spans += span
        }
        if (t != null) {
            val lead = firstM(LEAD_TIME, text.substring(0, t.from))
            spans += intArrayOf(lead?.from ?: t.from, t.to)
        }
        spans.sortBy { it[0] }
        // Side by side they are one piece.
        if (spans.size == 2 && (spans[1][0] <= spans[0][1] || JOIN.matcher(text.substring(spans[0][1], spans[1][0])).find())) {
            val merged = intArrayOf(spans[0][0], maxOf(spans[0][1], spans[1][1]))
            spans.clear()
            spans += merged
        }

        var date = d?.date
        if (date == null && time.isNotEmpty()) {
            val (h, mi) = time.split(':').map { it.toInt() }
            val over = h * 60 + mi <= now.hour * 60 + now.minute
            date = at.today.plusDays(if (over && !o.past) 1L else 0L)
        }
        val start = date ?: return null
        val ends = if (endTime.isNotEmpty() && endTime <= time) start.plusDays(1) else start
        return TypedDate(
            date = toLocalDateStr(start),
            time = time,
            endTime = endTime,
            endDate = if (endTime.isNotEmpty()) toLocalDateStr(ends) else "",
            dated = d != null,
            spans = spans.map { it[0] to it[1] },
            words = spans.joinToString(" ") { raw.substring(it[0], it[1]).trim() },
        )
    }

    // The last day in the text counts: it is the one that was just typed.
    for (d in days.asReversed()) {
        val t = if (wantsTime) pairOf(d) else null
        if (o.title && d.sense != Sense.YES) {
            val dayText = d.m!!.text
            val alone = d.sense == Sense.NEAR && (
                LEAD_DATE.matcher(text.substring(0, d.from)).find() ||
                    (pat("[a-z]$", true).matcher(dayText).find() && !pat("\\d").matcher(dayText).find() &&
                        text.substring(d.to).isBlank())
                )
            val near = hours.any { !it.bare && touching(text, it, d) } || PART_AFTER.matcher(text.substring(d.to)).find()
            if (!alone && !near) continue
        }
        return result(d, t)
    }

    if (o.want == "time" || o.want == "datetime") {
        for (t in hours.asReversed()) {
            val last = text.substring(t.to).isBlank()
            if (o.title && (t.bare || t.dotted) && !(said(t) && last)) continue
            if (!o.title && t.bare && o.want != "time" && !said(t)) continue
            return result(null, t)
        }
    }

    // In a field for a day, a number alone is the day of the month.
    val alone = if (!o.title && o.want != "time") firstM(ALONE, text) else null
    if (alone != null) {
        val n = alone["n"]!!.toInt()
        val date = nearest({ i -> wrap(at.today, i, n) }, at)
        if (date != null) return result(DayHit(0, text.length, null, Sense.YES, date, null), null)
    }
    return null
}
