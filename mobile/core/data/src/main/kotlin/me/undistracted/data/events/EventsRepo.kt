package me.undistracted.data.events

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Cached
import me.undistracted.data.store.Workspace
import me.undistracted.model.events.Event

/** Where Google events are kept. They are read only and never become a register. */
internal const val GOOGLE_EVENTS = "gcal_events_cache"

/** An item of `widget_events`. The id is a number there and stays one. */
internal object EventCodec : ItemCodec<Event> {
    override fun read(json: JsonObject): Event? = Event.of(json).takeIf { it.id.isNotEmpty() }

    override fun write(item: Event, old: JsonObject?): JsonObject {
        require(!item.isGoogle) { "a Google event is not kept here" }
        val base = old ?: item.json
        val stored = Event.of(base)
        val changed = LinkedHashMap(base)
        if ("id" !in base) changed["id"] = item.id.toLongOrNull()?.let(::JsonPrimitive) ?: JsonPrimitive(item.id)
        for ((key, now, was) in listOf(
            Triple("title", item.title, stored.title),
            Triple("startDate", item.startDate, stored.startDate),
            Triple("startTime", item.startTime, stored.startTime),
            Triple("endDate", item.endDate, stored.endDate),
            Triple("endTime", item.endTime, stored.endTime),
        )) {
            if (old == null || now != was) changed[key] = JsonPrimitive(now)
        }
        return JsonObject(changed)
    }

    override fun id(item: Event): String = item.id
}

private fun googleEvents(cached: Cached?): List<Event> {
    val list = cached?.let { runCatching { Json.parseToJsonElement(it.json) }.getOrNull() } as? JsonArray
    return list.orEmpty().filterIsInstance<JsonObject>().map(Event::of)
}

/** The events added here or in the extension, and those of Google next to them. */
class EventsRepo(private val ws: Workspace) : ListRepo<Event>(ws, "ev", EventCodec, newestFirst = false) {
    private val adding = Mutex()

    val google: Flow<List<Event>> = ws.cache.watch(GOOGLE_EVENTS).map(::googleEvents)

    suspend fun googleNow(): List<Event> = googleEvents(ws.cache.get(GOOGLE_EVENTS))

    /** A new event. Its id is the time [at], or the next number that is free. */
    suspend fun add(
        title: String,
        at: Long,
        startDate: String = "",
        startTime: String = "",
        endDate: String = "",
        endTime: String = "",
    ): Event = adding.withLock {
        val taken = ws.regs.tableNow("ev/").keys
        var id = at
        while ("ev/$id" in taken) id++
        Event(id.toString(), title, startDate, startTime, endDate, endTime).also { save(it) }
    }

    companion object {
        fun of(ws: Workspace): EventsRepo = ws.repo(EventsRepo::class, ::EventsRepo)
    }
}
