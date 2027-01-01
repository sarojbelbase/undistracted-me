package me.undistracted.app

import java.time.ZoneId
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.model.look.KATHMANDU
import me.undistracted.model.look.getSunTimes
import me.undistracted.sync.Paths

private const val DAY = 86_400_000L

private val KEYS = listOf("mode", "cardStyle", "accent", "palette", "canvasBg")

/** The synced look of [ws], as it changes. */
private fun synced(ws: Workspace): Flow<Look> =
    combine(KEYS.map { key -> ws.settings.app(key) { it ?: JsonNull } }) { values: Array<JsonElement> ->
        Look.of(JsonObject(KEYS.zip(values).filter { it.second != JsonNull }.toMap()))
    }

/** One choice of the look, written as `useSettingsStore.js` writes it. */
private suspend fun write(ws: Workspace, key: String, value: String) {
    val mode = ws.settings.app("mode") { (it as? JsonPrimitive)?.content }.first()
    ws.edits.edit {
        put(Paths.of("s", key), JsonPrimitive(value))
        if (key == "cardStyle") {
            // "auto" counts as dark, as resolvedModeKey does there.
            val at = Paths.of("s", "modePrefs", if (mode == "dark" || mode == "auto") "dark" else "light")
            val old = get(at) as? JsonObject ?: JsonObject(emptyMap())
            put(at, JsonObject(old + (key to JsonPrimitive(value))))
        }
    }
}

private fun Look.with(key: String, value: String): Look = when (key) {
    "mode" -> copy(mode = value)
    "cardStyle" -> copy(cardStyle = value)
    "accent" -> copy(accent = value)
    "palette" -> copy(palette = value)
    else -> error("not a look setting: $key")
}

/**
 * The look in use and the ways to change it. [workspace] gives the profile in
 * use, [redraw] draws the placed widgets again.
 */
class LookSource(
    private val store: LookStore,
    private val scope: CoroutineScope,
    private val workspace: Flow<Workspace>,
    private val redraw: suspend () -> Unit,
) {
    private val current = MutableStateFlow(store.read())
    private val phone = MutableStateFlow(store.own() != null)

    /** The mode is as chosen: "auto" and "phone" are for the reader to resolve. */
    val look: StateFlow<Look> = current.asStateFlow()

    /** True when this phone has a look of its own. */
    val own: StateFlow<Boolean> = phone.asStateFlow()

    private val watching = AtomicBoolean()

    /**
     * Follow the synced look from now on. This opens the records, so it is called
     * once something else has: a new install reads nothing to draw its first frame.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    fun watch() {
        if (!watching.compareAndSet(false, true)) return
        scope.launch(Dispatchers.IO) {
            workspace.flatMapLatest(::synced).distinctUntilChanged().collect {
                store.save(LookStore.json(it))
                publish()
            }
        }
    }

    /** [key] is `mode`, `cardStyle`, `accent` or `palette`. */
    suspend fun set(key: String, value: String) {
        withContext(Dispatchers.IO) {
            val mine = store.own()
            if (mine != null) {
                store.saveOwn(mine.with(key, value).clean())
                publish()
            } else if (value != PHONE_MODE) {
                write(workspace.first(), key, value)
            }
        }
        redraw()
    }

    /** On copies the look of now. Off goes back to the synced one. */
    suspend fun setOwn(on: Boolean) {
        withContext(Dispatchers.IO) {
            if (on == (store.own() != null)) return@withContext
            store.saveOwn(if (on) store.read() else null)
            publish()
        }
        redraw()
    }

    private fun publish() = synchronized(this) {
        current.value = store.read()
        phone.value = store.own() != null
    }
}

/** The next sunrise or sunset after [now], when "auto" changes. */
internal fun nextSun(now: Long, zone: ZoneId): Long? = (0..1).asSequence()
    .mapNotNull { getSunTimes(KATHMANDU.lat, KATHMANDU.lon, now + it * DAY, zone) }
    .flatMap { sequenceOf(it.sunrise, it.sunset) }
    .filter { it > now }
    .minOrNull()

/** Calls [apply] for [look] and, on "auto", again at each sunrise and sunset. One sleep at a time. */
internal suspend fun followSun(look: Look, now: () -> Long, apply: (Look) -> Unit) {
    while (true) {
        apply(look)
        if (look.mode != "auto") return
        val time = now()
        delay((nextSun(time, ZoneId.systemDefault()) ?: return) - time)
    }
}
