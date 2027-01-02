package me.undistracted.data.countdown

import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.events.EventsRepo
import me.undistracted.data.occasions.allDays
import me.undistracted.data.store.Workspace
import me.undistracted.model.countdown.Countdown
import me.undistracted.model.events.Event
import me.undistracted.model.occasions.Occasion

/** Everything a countdown can point at. [events] holds the Google ones too. */
data class CountdownSources(
    val custom: List<Countdown>,
    val events: List<Event>,
    val days: List<Occasion>,
)

fun Workspace.countdownSources(): Flow<CountdownSources> {
    val events = EventsRepo.of(this)
    return combine(countdowns.all, events.all, events.google, allDays()) { custom, own, google, days ->
        CountdownSources(custom, own + google, days)
    }.distinctUntilChanged()
}

suspend fun Workspace.countdownSourcesNow(): CountdownSources = countdownSources().first()

/** An id as the extension makes it. */
fun newCountdownId(now: Long): String = "cd_${now}_${UUID.randomUUID().toString().take(6)}"

/**
 * Saves a countdown with its twin among the events, with the same id, as the extension does, so
 * that it shows there too.
 */
suspend fun Workspace.saveCountdown(item: Countdown) {
    countdowns.save(item)
    val events = EventsRepo.of(this)
    val kept = events.now().firstOrNull { it.id == item.id }
    events.save(
        (kept ?: Event(item.id, json = JsonObject(mapOf("_fromCountdown" to JsonPrimitive(true))))).copy(
            title = item.title,
            startDate = item.targetDate,
            startTime = item.targetTime,
            endDate = item.targetDate,
            endTime = "",
        ),
    )
}

/** Removes a countdown and its twin. */
suspend fun Workspace.removeCountdown(id: String): Countdown? {
    val gone = countdowns.remove(id)
    EventsRepo.of(this).remove(id)
    return gone
}

suspend fun Workspace.restoreCountdown(item: Countdown) {
    countdowns.restore(item)
    saveCountdown(item)
}
