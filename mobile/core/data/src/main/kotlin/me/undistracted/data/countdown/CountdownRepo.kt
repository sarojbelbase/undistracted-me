package me.undistracted.data.countdown

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.countdown.Countdown
import me.undistracted.sync.JsJson
import me.undistracted.sync.Paths

/** Countdowns (`cd`) and the pin of each countdown face (`k/countdown_pinned_<id>`). */
class CountdownRepo(private val ws: Workspace) {
    private val list = ListRepo(ws, "cd", Codec, newestFirst = false)

    val all: Flow<List<Countdown>> = list.all

    suspend fun now(): List<Countdown> = list.now()

    suspend fun save(item: Countdown) = list.save(item)

    suspend fun remove(id: String): Countdown? = list.remove(id)

    suspend fun restore(item: Countdown) = list.restore(item)

    /** The pin of the countdown face [instanceId], or `null` when it has none. */
    fun pin(instanceId: String): Flow<JsonObject?> {
        val path = pinPath(instanceId)
        return ws.regs.table("k/").map { regs ->
            (regs[path]?.value as? JsonPrimitive)?.let { JsJson.parse(it.content) as? JsonObject }
        }.distinctUntilChanged()
    }

    /** Pins the face [instanceId] to [pin], which is kept as the extension's JSON string. `null` removes the pin. */
    suspend fun setPin(instanceId: String, pin: JsonObject?) {
        val path = pinPath(instanceId)
        ws.edits.edit {
            if (pin == null) remove(path) else put(path, JsonPrimitive(JsJson.write(pin)))
        }
    }

    private fun pinPath(instanceId: String) = Paths.of("k", "countdown_pinned_$instanceId")

    private object Codec : ItemCodec<Countdown> {
        override fun read(json: JsonObject): Countdown? = Countdown.read(json)

        override fun write(item: Countdown, old: JsonObject?): JsonObject = JsonObject(
            (old ?: JsonObject(emptyMap())) + listOf(
                "id" to JsonPrimitive(item.id),
                "title" to JsonPrimitive(item.title),
                "targetDate" to JsonPrimitive(item.targetDate),
                "targetTime" to JsonPrimitive(item.targetTime),
                "repeat" to JsonPrimitive(item.repeat),
                "mode" to JsonPrimitive(item.mode),
            ),
        )

        override fun id(item: Countdown): String = item.id
    }
}

/** The repo of this workspace, made once. */
val Workspace.countdowns: CountdownRepo get() = repo(CountdownRepo::class) { CountdownRepo(it) }
