package me.undistracted.widgets.core

import android.content.Context
import android.util.Log
import androidx.core.content.edit
import androidx.glance.appwidget.GlanceAppWidgetManager
import java.security.MessageDigest
import java.time.ZoneId
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.Profile
import me.undistracted.data.store.BindingDao
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.model.look.computeAutoMode
import me.undistracted.model.look.getSunTimes
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.widgets.WidgetRegistry

/** What widgets read from the app. Calls may read files. */
interface WidgetSource {
    fun bindings(): BindingDao
    /** The profile in use, which a newly placed widget shows. */
    suspend fun profile(): String
    /** `null` when the profile is gone from this phone. */
    suspend fun workspace(profileId: String): Workspace?
    suspend fun profiles(): List<Profile> = emptyList()
    /** The look of this phone only, used in place of the synced one. `null` for none. */
    fun ownLook(): Look? = null
    fun now(): Long = System.currentTimeMillis()
    fun zone(): ZoneId = ZoneId.systemDefault()
}

/** The `Application` is one of these, so that receivers and actions find the pusher. */
interface WidgetHost {
    val widgetPusher: WidgetPusher

    /** A widget was placed or removed. */
    suspend fun widgetsChanged() {}
}

internal sealed interface DrawnState {
    data class Data(val data: Any) : DrawnState
    data object Gone : DrawnState
    data object Setup : DrawnState
}

/** One widget as it is to be drawn. [signature] tells two of these apart. */
internal class Drawn(
    val state: DrawnState,
    val look: Look,
    val key: WidgetKey?,
    val retroColor: String?,
    val name: String?,
    val signature: String,
)

private const val PUSHED = "widget_pushed"

/** A binding made without asking. The setup screen takes it as not set up yet. */
internal val AUTO = JsonObject(mapOf("auto" to JsonPrimitive(true)))

/** A new face of a widget is sent when its data or look differs from the last one, and only then. */
class WidgetPusher(
    context: Context,
    private val source: WidgetSource,
    private val scope: CoroutineScope,
    private val specs: (String) -> WidgetSpec<*>? = WidgetRegistry::spec,
    private val wait: Long = 50,
    private val alarm: (Long?) -> Unit = { NextChangeScheduler.set(context.applicationContext, it) },
    private val previews: suspend (Look) -> Unit = PreviewSender(context)::send,
    private val send: suspend (appWidgetId: Int, type: String) -> Unit = { id, type -> update(context, id, type) },
) : SettingsSource {
    private val context = context.applicationContext
    private val pushed by lazy { this.context.getSharedPreferences(PUSHED, Context.MODE_PRIVATE) }
    private val open = ConcurrentHashMap<Int, MutableStateFlow<Drawn>>()
    private val watching = HashMap<Int, Pair<BindingRow, Job>>()
    private val watchLock = Mutex()
    private val sendLocks = ConcurrentHashMap<Int, Mutex>()
    private val armLock = Mutex()
    private val pending = HashSet<Int>()
    private var timer: Job? = null
    private var started = false

    /**
     * Watch the records of the placed widgets. Call once when the process starts.
     * With [now] false nothing is read until a widget is drawn or set up.
     */
    suspend fun start(now: Boolean = true) {
        started = true
        if (now) {
            watch()
            scope.launch { sendPreviews() }
        }
    }

    /**
     * Draw what has changed before this returns. A worker and an action call it at their
     * end: the watching may not have seen their edit yet, so every binding is looked at.
     * The widget [first] that was tapped, those that show the same and those the watching
     * saw change go before the rest. The alarm and the picker previews are not waited for.
     */
    suspend fun flush(first: Int? = null): Unit = withContext(Dispatchers.Default) {
        val poked = synchronized(pending) {
            timer?.cancel()
            timer = null
            pending.toSet().also { pending.clear() }
        }
        val rows = rows()
        val tapped = rows.firstOrNull { it.appWidgetId == first }
        val (soon, rest) = rows.partition {
            it.appWidgetId in poked || it.appWidgetId == first ||
                (tapped != null && it.profileId == tapped.profileId && it.instanceId == tapped.instanceId)
        }
        val looks = looks(rows)
        pushAll(soon, looks)
        pushAll(rest, looks)
        // In the scope, so that a caller that goes away does not stop them halfway.
        scope.launch {
            arm()
            sendPreviews()
        }
    }

    /** The stored look of each profile of [rows], read once for all of them. */
    private suspend fun looks(rows: List<BindingRow>): Map<String, Look> =
        rows.map { it.profileId }.distinct().mapNotNull { id ->
            try {
                source.workspace(id)?.let { id to storedLook(it) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                null
            }
        }.toMap()

    private suspend fun pushAll(rows: List<BindingRow>, looks: Map<String, Look>) = coroutineScope {
        for (row in rows) launch { push(row, looks[row.profileId]) }
    }

    /** The look that was chosen, "auto" not resolved. */
    internal suspend fun chosenLook(): Look = withContext(Dispatchers.Default) {
        source.ownLook() ?: source.workspace(source.profile())?.let { storedLook(it) } ?: Look.of(null)
    }

    private suspend fun sendPreviews() {
        try {
            previews(chosenLook())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Um", "no picker previews: ${e.javaClass.name}")
        }
    }

    /** The earliest time a placed widget changes by itself. */
    suspend fun nextChange(): Long? = withContext(Dispatchers.Default) {
        val now = source.now()
        val zone = source.zone()
        rows().mapNotNull { row ->
            try {
                val spec = specs(row.type) ?: return@mapNotNull null
                val ws = source.workspace(row.profileId) ?: return@mapNotNull null
                val own = spec.nextChange(ws, row.key(), now, zone)
                val sun = if (storedLook(ws).mode != "auto") null else nextSun(now, zone)
                // A time that has passed would ring at once, again and again.
                listOfNotNull(own, sun).filter { it > now }.minOrNull()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Um", "widget ${row.type} has no next time: ${e.javaClass.name}")
                null
            }
        }.minOrNull()
    }

    /** One alarm for the next change of any placed widget, none without one. */
    internal suspend fun arm() = armLock.withLock {
        try {
            alarm(nextChange())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Um", "no widget alarm: ${e.javaClass.name}")
        }
    }

    private suspend fun placedChanged() {
        WidgetPins.refresh()
        try {
            (context as? WidgetHost)?.widgetsChanged()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Um", "placed widgets not noted: ${e.javaClass.name}")
        }
    }

    /** What a widget shows now, kept up to date while its Glance session lives. */
    internal suspend fun open(appWidgetId: Int, spec: WidgetSpec<*>): StateFlow<Drawn> = withContext(Dispatchers.Default) {
        val new = binding(appWidgetId) == null
        val drawn = draw(appWidgetId, spec)
        val flow = open.getOrPut(appWidgetId) { MutableStateFlow(drawn) }
        flow.value = drawn
        // What the system asked for is on screen after this, so it is not sent again.
        pushed.edit { putString(appWidgetId.toString(), drawn.signature) }
        if (started) watch()
        if (new && binding(appWidgetId) != null) placedChanged()
        arm()
        flow
    }

    suspend fun removed(appWidgetId: Int) = withContext(Dispatchers.Default) {
        withContext(Dispatchers.IO) { source.bindings().delete(appWidgetId) }
        open.remove(appWidgetId)
        pushed.edit { remove(appWidgetId.toString()) }
        if (started) watch()
        placedChanged()
        arm()
    }

    /** After the setup screen: bind and draw. */
    override suspend fun bind(row: BindingRow): Unit = withContext(Dispatchers.Default) {
        withContext(Dispatchers.IO) { source.bindings().put(row) }
        if (started) watch()
        push(row)
        placedChanged()
        arm()
    }

    override suspend fun binding(appWidgetId: Int): BindingRow? =
        withContext(Dispatchers.IO) { source.bindings().get(appWidgetId) }

    override suspend fun bindings(): List<BindingRow> = rows()

    override suspend fun profile(): String = source.profile()

    override suspend fun profiles(): List<Profile> = source.profiles()

    override suspend fun workspace(profileId: String): Workspace? = source.workspace(profileId)

    override fun now(): Long = source.now()

    override fun zone(): ZoneId = source.zone()

    override suspend fun style(ws: Workspace): String = storedLook(ws).cardStyle

    override suspend fun changed() = flush()

    /** The look a widget of [ws] has now, "auto" resolved. */
    internal suspend fun look(ws: Workspace): Look = resolve(storedLook(ws))

    private suspend fun rows(): List<BindingRow> = withContext(Dispatchers.IO) { source.bindings().all() }

    private suspend fun push(row: BindingRow, look: Look? = null) {
        val spec = specs(row.type) ?: return
        try {
            // One at a time for one widget, so an old face never follows a new one.
            sendLocks.getOrPut(row.appWidgetId) { Mutex() }.withLock {
                val drawn = draw(row.appWidgetId, spec, look)
                val at = row.appWidgetId.toString()
                if (pushed.getString(at, null) == drawn.signature) return
                // Only now: a live session draws on every new value.
                open[row.appWidgetId]?.value = drawn
                send(row.appWidgetId, row.type)
                pushed.edit { putString(at, drawn.signature) }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // The last face stays. No record text goes into the log.
            Log.w("Um", "widget ${row.type} not drawn: ${e.javaClass.name}")
        }
    }

    // Reads records, so never on the main thread, whoever asks.
    private suspend fun draw(appWidgetId: Int, spec: WidgetSpec<*>, known: Look? = null): Drawn =
        withContext(Dispatchers.Default) { drawNow(appWidgetId, spec, known) }

    // [known] is the stored look of the profile of the binding, when it was read already.
    private suspend fun drawNow(appWidgetId: Int, spec: WidgetSpec<*>, known: Look?): Drawn {
        var row = binding(appWidgetId)?.takeIf { it.type == spec.type }
        if (row == null) {
            val profile = source.profile()
            val ws = source.workspace(profile)
            val instance = ws?.let { Bindings.choose(it, spec.type) }
            if (instance != null) {
                row = BindingRow(appWidgetId, spec.type, profile, instance, AUTO.toString())
                withContext(Dispatchers.IO) { source.bindings().put(row) }
            } else {
                val look = resolve(ws?.let { storedLook(it) } ?: noProfileLook())
                return drawn(spec, DrawnState.Setup, look, null, null, null, "")
            }
        }
        val key = row.key()
        val ws = source.workspace(key.profileId)
            ?: return drawn(spec, DrawnState.Gone, resolve(noProfileLook()), key, null, null, "")
        val look = resolve(known ?: storedLook(ws))
        if (!Bindings.present(ws, spec.type, key.instanceId)) {
            return drawn(spec, DrawnState.Gone, look, key, null, null, "")
        }
        val settings = ws.regs.tableNow(Paths.of("ws", key.instanceId) + "/")
        fun setting(field: String): String? {
            val path = Paths.of("ws", key.instanceId, field)
            val reg = settings[path]?.takeIf { Merge.isLive(path, it) } ?: return null
            return (reg.value as? JsonPrimitive)?.content
        }
        val (data, text) = prepare(spec, ws, key)
        val name = if (spec.type == "bookmark") setting("url") else null
        return drawn(spec, DrawnState.Data(data), look, key, setting("retroColor"), name, text)
    }

    private fun drawn(
        spec: WidgetSpec<*>,
        state: DrawnState,
        look: Look,
        key: WidgetKey?,
        retro: String?,
        name: String?,
        data: String,
    ): Drawn {
        val all = listOf(
            spec.type, state.javaClass.simpleName, look, key?.profileId, key?.instanceId, key?.local, retro, name,
            source.zone().id, data,
        ).joinToString("\u0000")
        val hash = MessageDigest.getInstance("SHA-256").digest(all.toByteArray()).joinToString("") { "%02x".format(it) }
        return Drawn(state, look, key, retro, name, hash)
    }

    private suspend fun <D : Any> prepare(spec: WidgetSpec<D>, ws: Workspace, key: WidgetKey): Pair<D, String> =
        prepared(spec, spec.data(ws, key, source.now(), source.zone()))

    private fun noProfileLook(): Look = source.ownLook() ?: Look.of(null)

    private suspend fun storedLook(ws: Workspace): Look {
        source.ownLook()?.let { return it }
        val regs = ws.regs.tableNow("s/")
        return Look.of(
            JsonObject(
                regs.filter { (path, reg) -> path.count { it == '/' } == 1 && Merge.isLive(path, reg) }
                    .map { (path, reg) -> Paths.decode(path.substring(2)) to reg.value!! }.toMap(),
            ),
        )
    }

    // "auto" goes by sunrise and sunset, which the launcher does not know.
    private fun resolve(look: Look): Look =
        if (look.mode != "auto") look else look.copy(mode = computeAutoMode(source.now(), source.zone()))

    private fun nextSun(now: Long, zone: ZoneId): Long? = (0..1).asSequence()
        .mapNotNull { getSunTimes(KATHMANDU_LAT, KATHMANDU_LON, now + it * DAY, zone) }
        .flatMap { sequenceOf(it.sunrise, it.sunset) }
        .filter { it > now }
        .minOrNull()

    private suspend fun watch() = watchLock.withLock {
        val rows = rows().associateBy { it.appWidgetId }
        (watching.keys - rows.keys).toList().forEach { watching.remove(it)?.second?.cancel() }
        for ((id, row) in rows) {
            val known = watching[id]
            if (known?.first == row && known.second.isActive) continue
            known?.second?.cancel()
            val inputs = inputs(row) ?: continue
            watching[id] = row to scope.launch { inputs.collect { poke(row.appWidgetId) } }
        }
    }

    private suspend fun inputs(row: BindingRow): Flow<Unit>? {
        val spec = specs(row.type) ?: return null
        val ws = source.workspace(row.profileId) ?: return null
        return merge(
            spec.inputs(ws, row.key()),
            ws.regs.table("s/").map {},
            ws.regs.table("w/").map {},
            ws.regs.table(Paths.of("ws", row.instanceId) + "/").map {},
        )
    }

    private fun poke(appWidgetId: Int) = synchronized(pending) {
        pending += appWidgetId
        if (timer?.isActive == true) return@synchronized
        timer = scope.launch {
            delay(wait)
            val ids = synchronized(pending) {
                timer = null
                pending.toList().also { pending.clear() }
            }
            // Not part of the timer, which flush may cancel.
            scope.launch {
                val rows = rows().filter { it.appWidgetId in ids }
                pushAll(rows, looks(rows))
                arm()
            }
        }
    }

    companion object {
        fun of(context: Context): WidgetPusher? = (context.applicationContext as? WidgetHost)?.widgetPusher

        private const val DAY = 86_400_000L
        private const val KATHMANDU_LAT = 27.7172
        private const val KATHMANDU_LON = 85.324

        private suspend fun update(context: Context, appWidgetId: Int, type: String) {
            val widget = WidgetRegistry.widget(type) ?: return
            widget.update(context, GlanceAppWidgetManager(context).getGlanceIdBy(appWidgetId))
        }
    }
}

internal fun BindingRow.key() = WidgetKey(
    type, profileId, instanceId,
    runCatching { Json.parseToJsonElement(local) as JsonObject }.getOrDefault(JsonObject(emptyMap())),
)

// A calendar month is 42 days, so the guard is wider than the 30 rows a list should send.
private const val GUARD_ROWS = 60
private const val GUARD_CHARS = 60_000
// Ids and names of kinds stay whole when the room is used up.
private const val SHORT = 40

private class Room(var chars: Int = GUARD_CHARS)

private fun cutJson(e: JsonElement, room: Room): JsonElement = when {
    e is JsonNull -> e
    e is JsonPrimitive && e.isString -> {
        val text = TextFit.cut(e.content, minOf(WIDGET_TEXT, maxOf(room.chars, SHORT)))
        room.chars -= text.length
        JsonPrimitive(text)
    }
    e is JsonArray -> JsonArray(
        buildList {
            for (item in e.take(GUARD_ROWS)) {
                if (room.chars <= 0) break
                add(cutJson(item, room))
            }
        },
    )
    e is JsonObject -> JsonObject(e.mapValues { cutJson(it.value, room) })
    else -> e
}

/**
 * [data] cut to what a widget may be sent, whatever the spec gave, so an update never fails
 * for its size. The text is what two of these are compared by.
 */
fun <D : Any> prepared(spec: WidgetSpec<D>, data: D): Pair<D, String> {
    val cut = cutJson(Json.encodeToJsonElement(spec.serializer, data), Room())
    return Json.decodeFromJsonElement(spec.serializer, cut) to cut.toString()
}
