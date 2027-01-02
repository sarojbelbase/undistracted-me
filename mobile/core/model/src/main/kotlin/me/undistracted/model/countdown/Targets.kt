package me.undistracted.model.countdown

import java.time.Instant
import java.time.ZoneId
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.model.events.Event
import me.undistracted.model.events.humanize
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.nextOccurrence as nextDay
import me.undistracted.model.occasions.occasionTitle

// What a countdown widget counts to: resolveTarget of app/widgets/countdown/utils.js.

private const val GRACE_MS = 2 * 60_000L

/** What is shown. [at] is the moment counted to, or from when [since]. [time] is `HH:MM` or "". */
data class Shown(val id: String, val title: String, val at: Long, val since: Boolean = false, val time: String = "")

/** [shown] is `null` with nothing to count to. [gone] says that the pinned thing is not there any more. */
data class Pick(val shown: Shown?, val gone: Boolean = false, val pinned: Boolean = false)

/** The key of a stored pin, as `custom:cd_1`. `null` for no pin, which is Automatic. */
fun pinKey(pin: JsonObject?): String? {
    val type = pin?.text("type") ?: return null
    val id = pin.text(if (type == "event") "eventId" else "id") ?: return null
    return "$type:$id"
}

private fun startOf(event: Event, today: String, zone: ZoneId): Long? =
    localMs(event.startDate.ifEmpty { today }, event.startTime.ifEmpty { "00:00" }, zone)

private fun of(event: Event, at: Long) = Shown(event.id, event.title, at, time = event.startTime)

private fun of(cd: Countdown, now: Long, zone: ZoneId): Shown? {
    val since = cd.mode == "since"
    val at = runCatching {
        if (since) localMs(cd.targetDate, cd.targetTime.ifEmpty { "00:00" }, zone) else nextOccurrence(cd, now, zone)
    }.getOrNull() ?: return null
    return Shown(cd.id, cd.title, at, since, cd.targetTime)
}

/** The next event, else the nearest countdown that is ahead, else one that counts up. */
fun automaticTarget(events: List<Event>, custom: List<Countdown>, now: Long, zone: ZoneId): Shown? {
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().toString()
    events.mapNotNull { e -> startOf(e, today, zone)?.takeIf { it > now }?.let { e to it } }
        .minByOrNull { it.second }
        ?.let { return of(it.first, it.second) }
    return custom.mapNotNull { of(it, now, zone) }
        .filter { it.since || it.at > now }
        .sortedWith(compareBy<Shown>({ it.since }, { it.at }))
        .firstOrNull()
}

/**
 * What a widget with [pin] shows. A pin that has run out, or whose target is gone, is left as it
 * is stored: the widget goes on with Automatic.
 */
fun pickTarget(pin: JsonObject?, events: List<Event>, custom: List<Countdown>, now: Long, zone: ZoneId): Pick {
    fun auto(gone: Boolean = false) = Pick(automaticTarget(events, custom, now, zone), gone)
    return when (pin?.text("type")) {
        "custom" -> custom.firstOrNull { it.id == pin.text("id") }?.let { of(it, now, zone) }
            ?.let { Pick(it, pinned = true) } ?: auto(gone = true)
        "event" -> {
            val event = events.firstOrNull { it.id == pin.text("eventId") } ?: return auto(gone = true)
            val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().toString()
            val at = startOf(event, today, zone) ?: return auto(gone = true)
            if (at < now - GRACE_MS) auto() else Pick(of(event, at), pinned = true)
        }
        // Snapshots: the pin carries its own title and date.
        "task", "occasion" -> {
            val at = pin.text(if (pin.text("type") == "task") "due" else "nextDate")
                ?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
            // A day that is over for good would stand there as "now" for ever.
            if (at == null || at < now - DAY_MS) auto()
            else Pick(Shown(pin.text("id").orEmpty(), pin.text("title").orEmpty(), at), pinned = true)
        }
        else -> auto()
    }
}

/** The words of the time as the extension says them: "in 4 years", "tomorrow", "5 days ago". */
fun phrase(shown: Shown, now: Long, zone: ZoneId): String = humanize(shown.at.toDouble(), now, zone).full

/** One thing that can be picked to count to, and the pin that does it. */
data class PinChoice(val key: String, val title: String, val at: Long, val pin: JsonObject)

private fun pinOf(vararg fields: Pair<String, JsonPrimitive>) = JsonObject(mapOf(*fields))

fun occasionPin(occasion: Occasion, now: Long, zone: ZoneId): PinChoice {
    val title = occasionTitle(occasion.name, occasion.type, occasion.source)
    val at = nextDay(occasion.month.toDouble(), occasion.day.toDouble(), now, zone)
    return PinChoice(
        "occasion:${occasion.id}", title, at,
        pinOf(
            "type" to JsonPrimitive("occasion"), "id" to JsonPrimitive(occasion.id),
            "title" to JsonPrimitive(title), "nextDate" to JsonPrimitive(Instant.ofEpochMilli(at).toString()),
        ),
    )
}

/** Countdowns, then the coming events, then the special days, each soonest first. */
fun pinChoices(
    custom: List<Countdown>,
    events: List<Event>,
    occasions: List<Occasion>,
    now: Long,
    zone: ZoneId,
): List<PinChoice> {
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().toString()
    val own = custom.mapNotNull { cd ->
        of(cd, now, zone)?.let {
            PinChoice("custom:${cd.id}", cd.title, it.at, pinOf("type" to JsonPrimitive("custom"), "id" to JsonPrimitive(cd.id)))
        }
    }.sortedBy { it.at }
    val ids = custom.map { it.id }.toSet()
    val ahead = events
        // The twin of a countdown is that countdown.
        .filter { it.id !in ids }
        .mapNotNull { e -> startOf(e, today, zone)?.takeIf { it >= now - GRACE_MS }?.let { e to it } }
        .sortedBy { it.second }
        .map { (e, at) ->
            // Our own ids are numbers where they are kept, and the computer compares them as such.
            val id = e.id.toLongOrNull()?.takeIf { !e.isGoogle }?.let(::JsonPrimitive) ?: JsonPrimitive(e.id)
            PinChoice("event:${e.id}", e.title, at, pinOf("type" to JsonPrimitive("event"), "eventId" to id))
        }
    val days = occasions.map { occasionPin(it, now, zone) }.sortedBy { it.at }.distinctBy { it.title to it.at }
    return own + ahead + days
}
