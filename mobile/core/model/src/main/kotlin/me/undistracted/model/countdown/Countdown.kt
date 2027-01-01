package me.undistracted.model.countdown

import java.time.LocalDateTime
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeParseException
import kotlin.math.abs
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// Port of app/widgets/countdown/utils.js. Times are epoch milliseconds. A date and time with no
// zone are read in [zone], as the extension's browser reads them.

const val DAY_MS = 86_400_000L
private const val MINUTE_MS = 60_000L

/** One countdown (`cd`). [json] keeps the fields this app does not know. */
data class Countdown(
    val id: String,
    val title: String,
    val targetDate: String,
    val targetTime: String,
    val repeat: String,
    val mode: String,
    val json: JsonObject,
) {
    companion object {
        /** `null` for an object that is no countdown. */
        fun read(json: JsonObject): Countdown? {
            val id = json.text("id") ?: return null
            return Countdown(
                id = id,
                title = json.text("title").orEmpty(),
                targetDate = json.text("targetDate").orEmpty(),
                targetTime = json.text("targetTime").orEmpty(),
                repeat = json.text("repeat").orEmpty(),
                mode = json.text("mode").orEmpty(),
                json = json,
            )
        }
    }
}

/** A count of days, hours, minutes, as the widget shows it. */
data class Remaining(val days: Long, val hours: Long, val minutes: Long, val totalSeconds: Long)

/** A count since a date: whole units, and the months and years on average lengths. */
data class Elapsed(val days: Long, val hours: Long, val minutes: Long, val months: Long, val years: Long, val totalSeconds: Long)

internal fun JsonObject.text(field: String): String? =
    (this[field] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

/** A local date and time in [zone], or `null` when it is no date and time. */
fun localMs(date: String, time: String, zone: ZoneId): Long? = try {
    LocalDateTime.parse("${date}T$time").at(zone)
} catch (_: DateTimeParseException) {
    null
}

private fun LocalDateTime.at(zone: ZoneId): Long = atZone(zone).toInstant().toEpochMilli()

/** A date that has passed counts up ("since"), unless it comes around again. A day without a time has passed when the day is over. */
fun modeOf(cd: Countdown, now: Long, zone: ZoneId): String {
    if (cd.repeat.isNotEmpty() && cd.repeat != "none") return "countdown"
    val end = localMs(cd.targetDate, cd.targetTime.ifEmpty { "23:59:59" }, zone) ?: return "countdown"
    return if (end < now) "since" else "countdown"
}

/** The next future occurrence of a countdown. Without a repeat it is the date as it is, even in the past. */
fun nextOccurrence(cd: Countdown, now: Long, zone: ZoneId): Long {
    val base = LocalDateTime.parse("${cd.targetDate}T${cd.targetTime.ifEmpty { "00:00" }}")
    if (cd.repeat.isEmpty() || cd.repeat == "none") return base.at(zone)
    if (base.at(zone) > now) return base.at(zone)

    // The day of the month first set is kept, so Jan 31 gives Feb 28 and then Mar 31, not Mar 3.
    val anchorDay = base.dayOfMonth
    val anchorMonth = base.monthValue
    var next = base
    while (next.at(zone) <= now) {
        next = when (cd.repeat) {
            "weekly" -> next.plusDays(7)
            "monthly" -> {
                val ym = YearMonth.from(next).plusMonths(1)
                LocalDateTime.of(ym.year, ym.monthValue, minOf(anchorDay, ym.lengthOfMonth()), next.hour, next.minute)
            }
            "yearly" -> {
                val year = next.year + 1
                val length = YearMonth.of(year, anchorMonth).lengthOfMonth()
                LocalDateTime.of(year, anchorMonth, minOf(anchorDay, length), next.hour, next.minute)
            }
            else -> return next.at(zone)
        }
    }
    return next.at(zone)
}

/** The days, hours and minutes left until [target], rounded up to the second. Zero when it has come. */
fun remaining(target: Long, now: Long): Remaining {
    val totalSeconds = (maxOf(0L, target - now) + 999) / 1000
    return Remaining(
        days = totalSeconds / 86_400,
        hours = totalSeconds % 86_400 / 3600,
        minutes = totalSeconds % 3600 / 60,
        totalSeconds = totalSeconds,
    )
}

/** The time since [target], whole seconds down. */
fun elapsed(target: Long, now: Long): Elapsed {
    val totalSeconds = maxOf(0L, now - target) / 1000
    val days = totalSeconds / 86_400
    return Elapsed(
        days = days,
        hours = totalSeconds % 86_400 / 3600,
        minutes = totalSeconds % 3600 / 60,
        months = (days / 30.44).toLong(),
        years = (days / 365.25).toLong(),
        totalSeconds = totalSeconds,
    )
}

/** "12 days", "1 day", "3 hours", "5 minutes": how far away a date is, whichever way. */
fun spanTo(date: Long, now: Long): String {
    val minutes = Math.round(abs(date - now).toDouble() / MINUTE_MS)
    fun plural(n: Long, word: String) = "$n $word${if (n == 1L) "" else "s"}"
    return when {
        minutes < 60 -> plural(minutes, "minute")
        minutes < 1440 -> plural(Math.round(minutes / 60.0), "hour")
        else -> plural(Math.round(minutes / 1440.0), "day")
    }
}

/** What a pin can point at: a countdown of this list, a snapshot of a task or of a special day. */
sealed interface Target {
    val title: String
    val id: String
    val nextDate: Long
    val mode: String
}

/** A countdown target: the date to count to, and the fields the face shows. */
data class CountdownTarget(
    override val title: String,
    override val nextDate: Long,
    val startTime: String,
    override val id: String,
    val repeat: String,
    override val mode: String,
) : Target

/** A task or special day target, which has no countdown of its own. */
data class SnapshotTarget(override val title: String, override val nextDate: Long, override val id: String) : Target {
    override val mode: String get() = "countdown"
}

/** A pin and what it resolves to: [target] is `null` when the pinned thing is gone. */
data class Resolved<T : Target>(val target: T?, val shouldClearPin: Boolean)

/** A pin to a countdown of this list. It is kept when its countdown is gone, so that it can come back. */
fun resolveCustomTarget(pinnedId: String, custom: List<Countdown>, now: Long, zone: ZoneId): Resolved<CountdownTarget> {
    val cd = custom.firstOrNull { it.id == pinnedId } ?: return Resolved(null, shouldClearPin = false)
    val next = if (cd.mode == "since") localMs(cd.targetDate, cd.targetTime.ifEmpty { "00:00" }, zone)!! else nextOccurrence(cd, now, zone)
    val target = CountdownTarget(cd.title, next, cd.targetTime, cd.id, cd.repeat, cd.mode.ifEmpty { "countdown" })
    return Resolved(target, shouldClearPin = false)
}

/** A task pin holds its own snapshot of the due date. A missing or wrong date clears the pin. */
fun resolveTaskTarget(id: String, title: String, due: String): Resolved<SnapshotTarget> =
    resolveSnapshot(id, title, due)

/** A special day pin holds the next date as an ISO string. A missing or wrong date clears the pin. */
fun resolveOccasionTarget(id: String, title: String, nextDate: String): Resolved<SnapshotTarget> =
    resolveSnapshot(id, title, nextDate)

private fun resolveSnapshot(id: String, title: String, at: String): Resolved<SnapshotTarget> {
    val ms = if (at.isEmpty()) null else runCatching { java.time.Instant.parse(at).toEpochMilli() }.getOrNull()
    return if (ms == null) Resolved(null, shouldClearPin = true) else Resolved(SnapshotTarget(title, ms, id), shouldClearPin = false)
}
