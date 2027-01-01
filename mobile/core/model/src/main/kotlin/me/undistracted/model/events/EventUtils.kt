package me.undistracted.model.events

import java.time.ZoneId
import me.undistracted.model.time.toLocalDateStr

// Port of app/widgets/events/utils.js. The words are those of events/copy.js.

private const val NOW = "Now"
private const val TODAY = "Today"

/** Lengths to pick from, in minutes. */
val LENGTHS = listOf("30", "60", "120")

private const val LIVE_WITHOUT_END = 30 * 60 * 1000

data class Ending(val endDate: String, val endTime: String)

data class NextEvent(val event: Event, val isActive: Boolean)

private fun today(now: Long, zone: ZoneId) = toLocalDateStr(zoned(now, zone).toLocalDate())

fun isPast(event: Event, now: Long, zone: ZoneId): Boolean = with(event) {
    when {
        endDate.isNotEmpty() && endTime.isNotEmpty() -> millis(endDate, endTime, zone) < now
        startDate.isNotEmpty() && startTime.isNotEmpty() -> millis(startDate, startTime, zone) < now
        startDate.isNotEmpty() -> startDate < today(now, zone)
        else -> false
    }
}

/** The date [offset] days from today. */
fun getDateOffset(offset: Int, now: Long, zone: ZoneId): String =
    toLocalDateStr(zoned(now, zone).toLocalDate().plusDays(offset.toLong()))

/** "Today", "Tomorrow", "Later" or "Past". */
fun bucketLabel(dateStr: String, now: Long, zone: ZoneId): String {
    if (dateStr.isEmpty()) return TODAY
    val h = humanizeTime(dateStr, now, zone)
    return when {
        h.isToday -> TODAY
        h.isTomorrow -> "Tomorrow"
        h.direction == "future" -> "Later"
        else -> "Past"
    }
}

fun groupEventsByBucket(events: List<Event>, now: Long, zone: ZoneId): Map<String, List<Event>> {
    val found = events.groupBy { bucketLabel(it.startDate, now, zone) }
    return listOf(TODAY, "Tomorrow", "Later", "Past").associateWith { found[it].orEmpty() }
}

/** The end of an event that starts then and lasts that many minutes. */
fun applyDuration(startDate: String, startTime: String, mins: Int, zone: ZoneId): Ending {
    if (startDate.isEmpty() || startTime.isEmpty()) return Ending(startDate, "")
    val start = millis(startDate, startTime, zone)
    if (start.isNaN()) return Ending(startDate, "")
    // Minutes on the clock, as Date.setMinutes counts them.
    val end = zoned(start.toLong(), zone).toLocalDateTime().plusMinutes(mins.toLong()).atZone(zone)
    return Ending(toLocalDateStr(end.toLocalDate()), "%02d:%02d".format(end.hour, end.minute))
}

/** "none", one of [LENGTHS] or "custom". */
fun lengthOf(event: Event, zone: ZoneId): String = with(event) {
    if (endTime.isEmpty() && (endDate.isEmpty() || endDate == startDate)) return "none"
    LENGTHS.firstOrNull {
        val end = applyDuration(startDate, startTime, it.toInt(), zone)
        end.endTime.isNotEmpty() && end.endDate == endDate.ifEmpty { startDate } && end.endTime == endTime
    } ?: "custom"
}

/** "8:15 AM" from "08:15", null without a time. */
fun fmt12(time: String): String? {
    if (time.isEmpty()) return null
    val (h, m) = clock(time)
    return "${if (h % 12 == 0) 12 else h % 12}:${m.toString().padStart(2, '0')} ${if (h >= 12) "PM" else "AM"}"
}

/** "45 min" or "1h 30m", null for more than one day or unknown. */
fun calcDuration(startTime: String, endTime: String, startDate: String, endDate: String): String? {
    if (startTime.isEmpty() || endTime.isEmpty()) return null
    if (endDate.isNotEmpty() && startDate.isNotEmpty() && endDate != startDate) return null
    val (sh, sm) = clock(startTime)
    val (eh, em) = clock(endTime)
    val diff = (eh * 60 + em) - (sh * 60 + sm)
    if (diff <= 0 || diff > 1440) return null
    if (diff < 60) return "$diff min"
    return if (diff % 60 > 0) "${diff / 60}h ${diff % 60}m" else "${diff / 60}h"
}

/** "Fri, Apr 3", with the year when it is not this one. */
fun formatExplicitDate(dateStr: String, now: Long, zone: ZoneId): String {
    val d = day(dateStr) ?: return dateStr
    val year = if (d.year == zoned(now, zone).year) "" else ", ${d.year}"
    return "${WEEKDAYS[d.dayOfWeek.value - 1].take(3)}, ${SHORT_MONTHS[d.monthValue - 1]} ${d.dayOfMonth}$year"
}

fun datePrefixFor(dateStr: String, now: Long, zone: ZoneId): String? {
    if (dateStr.isEmpty()) return null
    val h = humanizeTime(dateStr, now, zone)
    return when {
        h.isToday -> null
        h.isTomorrow -> "Tomorrow"
        h.direction == "future" -> formatExplicitDate(dateStr, now, zone)
        else -> h.calendar
    }
}

/** "Now", "2:30 PM" or "Tomorrow, 2:30 PM". */
fun whenLabel(event: Event, now: Long, zone: ZoneId): String {
    if (isLiveNow(event, now, zone)) return NOW
    return listOfNotNull(datePrefixFor(event.startDate, now, zone), fmt12(event.startTime))
        .joinToString(", ").ifEmpty { TODAY }
}

fun isLiveNow(event: Event, now: Long, zone: ZoneId): Boolean {
    val today = today(now, zone)
    val date = event.startDate.ifEmpty { today }
    if (date != today || event.startTime.isEmpty()) return false
    val start = millis(date, event.startTime, zone)
    if (now < start) return false
    if (event.endTime.isNotEmpty()) return now < millis(event.endDate.ifEmpty { date }, event.endTime, zone)
    return now - start < LIVE_WITHOUT_END
}

/** The one that runs now, else the nearest one to come. */
fun getNextEventToShow(events: List<Event>, now: Long, zone: ZoneId): NextEvent? {
    val active = events.firstOrNull {
        it.startDate.isNotEmpty() && it.endDate.isNotEmpty() && it.startTime.isNotEmpty() && it.endTime.isNotEmpty() &&
            now >= millis(it.startDate, it.startTime, zone) && now <= millis(it.endDate, it.endTime, zone)
    }
    if (active != null) return NextEvent(active, true)
    return events.filter { it.startDate.isNotEmpty() && it.startTime.isNotEmpty() }
        .map { it to millis(it.startDate, it.startTime, zone) }
        .filter { it.second > now }
        .minByOrNull { it.second }
        ?.let { NextEvent(it.first, false) }
}

/** "in 5 min", "in 1 hour" or "now". */
fun getTimeUntilEvent(event: Event, now: Long, zone: ZoneId): String {
    val start = millis(event.startDate, event.startTime, zone)
    if (start <= now) return "now"
    val h = humanize(start, now, zone)
    return if (h.compact == "<1m") "now" else h.full
}

/** "9:30 AM", "" without a time. */
fun formatEventStartTime(event: Event): String = fmt12(event.startTime).orEmpty()
