package me.undistracted.data.repo

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.EditTx
import me.undistracted.data.store.Workspace
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Regs

/** One kind of item in a list, as the extension stores it. */
interface ItemCodec<T> {
    /** `null` for an object that is no item. It is not shown and stays as it is. */
    fun read(json: JsonObject): T?

    /** [old] is what is stored now: change the known fields in it, so the others stay. */
    fun write(item: T, old: JsonObject?): JsonObject

    /** The id as it is, not encoded. */
    fun id(item: T): String
}

/** What [ListRepo.remove] took, kept for an undo. */
private class Gone(val json: JsonObject, val order: List<String>)

/**
 * The list at [at] (`tk`, or `Paths.of("x", widgetId)`) in the order the extension shows it.
 * Make one with [Workspace.repo].
 */
open class ListRepo<T>(
    private val ws: Workspace,
    val at: String,
    private val codec: ItemCodec<T>,
    private val newestFirst: Boolean,
) {
    private val gone = ConcurrentHashMap<String, Gone>()

    val all: Flow<List<T>> = ws.regs.table("$at/").map(::items).distinctUntilChanged().flowOn(Dispatchers.Default)

    suspend fun now(): List<T> = items(ws.regs.tableNow("$at/"))

    /** A new item goes to the front of a newest first list, else to the end. A known one stays. */
    suspend fun save(item: T) {
        val id = codec.id(item)
        val path = path(id)
        fun EditTx.write() = put(path, codec.write(item, get(path) as? JsonObject))

        // An item the stored order does not name is placed by its stamp, so a new stamp would
        // move it. Then the order shown is stored with it, as the extension does.
        var unplaced = false
        ws.edits.edit {
            val order = (get("$at/${Merge.ORDER}") as? JsonArray).orEmpty()
            unplaced = get(path) != null && JsonPrimitive(Paths.encode(id)) !in order
            if (!unplaced) write()
        }
        if (!unplaced) return
        val shown = ids().map(Paths::decode)
        ws.edits.edit {
            write()
            arrange(at, shown)
        }
    }

    /** The item that was there, or `null`. */
    suspend fun remove(id: String): T? {
        val path = path(id)
        val order = ids()
        var taken: JsonObject? = null
        ws.edits.edit {
            taken = get(path) as? JsonObject
            if (taken != null) remove(path)
        }
        val json = taken ?: return null
        gone[id] = Gone(json, order)
        return codec.read(json)
    }

    /**
     * Undo a [remove]: back in its place, with the fields this app does not know. Without a
     * [remove] before, as after the process died, it is a [save].
     */
    suspend fun restore(item: T) {
        val id = codec.id(item)
        val path = path(id)
        val was = gone.remove(id)
        val arranged = was?.let { placed(Paths.encode(id), it.order, ids()) }
        ws.edits.edit {
            put(path, codec.write(item, get(path) as? JsonObject ?: was?.json))
            if (arranged != null) arrange(at, arranged.map(Paths::decode))
        }
    }

    /** [current] with [id] behind the nearest item that was before it in [old]. */
    private fun placed(id: String, old: List<String>, current: List<String>): List<String> {
        val rest = current - id
        val before = old.take(old.indexOf(id).coerceAtLeast(0)).lastOrNull { it in rest }
        val index = if (before == null) 0 else rest.indexOf(before) + 1
        return rest.take(index) + id + rest.drop(index)
    }

    private fun path(id: String): String {
        require(id.isNotEmpty()) { "an item needs an id" }
        return "$at/${Paths.encode(id)}"
    }

    /** Encoded, as shown. */
    private suspend fun ids(): List<String> = Merge.orderedIds(ws.regs.tableNow("$at/"), at, newestFirst)

    private fun items(regs: Regs): List<T> = Merge.orderedIds(regs, at, newestFirst).mapNotNull { id ->
        (regs["$at/$id"]?.value as? JsonObject)?.let(codec::read)
    }
}
