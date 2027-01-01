package me.undistracted.model.events

import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.math.ceil
import me.undistracted.model.time.toLocalDateStr

// Port of app/widgets/events/agendaModel.js. The words are those of events/copy.js.

private const val MINUTE = 60_000L
private const val DEFAULT_LENGTH = 30 * MINUTE
const val SOON_MINS = 10

/** [start] and [end] are ms, NaN for a date that is none. */
data class Span(val first: String, val last: String, val allDay: Boolean, val start: Double, val end: Double, val days: Int)

data class Day(val day: String, val events: List<Event>)

fun dateOf(day: String, zone: ZoneId): Double = millis(day, "00:00", zone)

fun addDays(day: String, n: Int): String = day(day)?.let { toLocalDateStr(it.plusDays(n.toLong())) } ?: day

private fun daysBetween(from: String, to: String): Int {
    val a = day(from) ?: return 0
    val b = day(to) ?: return 0
    return ChronoUnit.DAYS.between(a, b).toInt()
}

fun keyOf(event: Event): String = "${if (event.isGoogle) "gcal" else "local"}-${event.id}"

/** First and last day of an event and the moments it starts and ends. */
fun spanOf(event: Event, today: String, zone: ZoneId): Span {
    val first = event.startDate.ifEmpty { today }
    val allDay = event.startTime.isEmpty()
    var last = if (event.endDate > first) event.endDate else first
    // Google's end is the day after the last one, and so is an end at midnight.
    if (last > first && ((allDay && event.isGoogle) || event.endTime == "00:00")) last = addDays(last, -1)
    val start = millis(first, event.startTime.ifEmpty { "00:00" }, zone)
    val end = when {
        allDay -> dateOf(addDays(last, 1), zone)
        event.endTime.isNotEmpty() -> millis(event.endDate.ifEmpty { first }, event.endTime, zone)
        else -> start + DEFAULT_LENGTH
    }
    return Span(first, last, allDay, start, end, daysBetween(first, last) + 1)
}

private fun todayOf(now: Long, zone: ZoneId) = toLocalDateStr(zoned(now, zone).toLocalDate())

fun isOver(event: Event, now: Long, zone: ZoneId): Boolean = spanOf(event, todayOf(now, zone), zone).end <= now

/** How far a timed event that runs is along, from 0 to 1, else null. */
fun progressOf(event: Event, now: Long, zone: ZoneId): Double? {
    val span = spanOf(event, todayOf(now, zone), zone)
    if (span.allDay || now < span.start || now >= span.end) return null
    return (now - span.start) / (span.end - span.start)
}

/** NaN for a date that is none. */
fun minutesUntil(event: Event, now: Long, zone: ZoneId): Double =
    ceil((spanOf(event, todayOf(now, zone), zone).start - now) / MINUTE)

/** The next timed event of today that has not started. */
fun nextToday(events: List<Event>, now: Long, zone: ZoneId): Event? {
    val today = todayOf(now, zone)
    var best: Event? = null
    var bestStart = Double.POSITIVE_INFINITY
    for (event in events) {
        val span = spanOf(event, today, zone)
        if (span.first != today || span.allDay || event.answer == "no") continue
        if (span.start > now && span.start < bestStart) {
            best = event
            bestStart = span.start
        }
    }
    return best
}

/** Whole days first and then by time. [newestFirst] turns the days around. */
fun byDay(events: List<Event>, today: String, zone: ZoneId, newestFirst: Boolean = false): List<Day> {
    val days = events.map { it to spanOf(it, today, zone) }.groupBy { it.second.first }.toSortedMap()
    val order = if (newestFirst) days.keys.reversed() else days.keys.toList()
    return order.map { day ->
        val sorted = days.getValue(day).sortedWith { a, b ->
            val whole = b.second.allDay.compareTo(a.second.allDay)
            val by = a.second.start - b.second.start
            if (whole != 0) whole else if (by < 0) -1 else if (by > 0) 1 else 0
        }
        Day(day, sorted.map { it.first })
    }
}

private fun inTime(mins: Int): String =
    if (mins >= 60) "in ${mins / 60}h ${if (mins % 60 != 0) "${mins % 60}m" else ""}".trim() else "in $mins min"

private fun whenWords(day: String, today: String): String {
    val away = daysBetween(today, day)
    if (away == 1) return "next tomorrow"
    val date = day(day) ?: return "next on Invalid Date"
    val words = if (away < 7) WEEKDAYS[date.dayOfWeek.value - 1] else "${SHORT_MONTHS[date.monthValue - 1]} ${date.dayOfMonth}"
    return "next on $words"
}

/** The line over the list. It only counts what is still to come or running. */
fun summaryOf(events: List<Event>, now: Long, zone: ZoneId): String {
    val today = todayOf(now, zone)
    val open = events.filter { it.answer != "no" }.map { it to spanOf(it, today, zone) }.filter { it.second.end > now }
    val todays = open.filter { it.second.first <= today }
    if (todays.isEmpty()) {
        val later = open.map { it.second.first }.minOrNull()
        return listOfNotNull("Nothing more today", later?.let { whenWords(it, today) }).joinToString(", ")
    }
    val next = nextToday(events, now, zone)
    val tail = if (next != null) {
        val mins = minutesUntil(next, now, zone).toInt()
        if (mins <= 60) "next ${inTime(mins)}" else "next at ${fmt12(next.startTime)}"
    } else if (todays.any { progressOf(it.first, now, zone) != null }) {
        "one on now"
    } else {
        null
    }
    val left = if (todays.size == 1) "1 event left today" else "${todays.size} events left today"
    return listOfNotNull(left, tail).joinToString(", ")
}
