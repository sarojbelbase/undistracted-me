package me.undistracted.data.store

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.model.shared.Shared
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Put
import me.undistracted.sync.Reg
import me.undistracted.sync.Regs
import me.undistracted.sync.Stamper
import me.undistracted.sync.applyEdit
import me.undistracted.sync.defaultRule
import me.undistracted.sync.orderPut

interface Edits {
    /** One transaction: marks the shards and asks for a sync. A [block] that throws changes nothing. */
    suspend fun edit(block: EditTx.() -> Unit)
}

interface EditTx {
    val now: Long

    /** The value shown at [path], with what this edit did so far. */
    fun get(path: String): JsonElement?

    fun put(path: String, value: JsonElement)

    fun remove(path: String)

    /** Show the list at [list] (`tk`, `x/<widget>`) in the order of [ids], not encoded. */
    fun arrange(list: String, ids: List<String>)

    /**
     * Save a note from an editor that started from the register [base], `null` for a new one.
     * When the text changed since then, both texts are kept.
     */
    fun putNote(path: String, value: JsonObject, base: Reg?)
}

internal val isDefault by lazy { defaultRule(Shared.defaults.app, JsonObject(Shared.defaults.widgets)) }

/** Is the list at [at] shown with new items first? */
private fun newestFirst(at: String) = at.startsWith("x/") || Shared.sync.lists.any { it.at == at && it.newestFirst }

private fun textOf(value: JsonElement?): String =
    ((value as? JsonObject)?.get("text") as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content ?: ""

private fun finite(value: JsonElement): Boolean = when (value) {
    is JsonObject -> value.values.all(::finite)
    is JsonArray -> value.all(::finite)
    is JsonPrimitive -> value.isString || (value.content.toDoubleOrNull()?.isFinite() != false)
}

class RoomEdits(
    private val db: WorkspaceDb,
    private val deviceId: DeviceId,
    private val now: () -> Long,
    private val onEdited: () -> Unit,
) : Edits {
    override suspend fun edit(block: EditTx.() -> Unit) {
        // A caller that goes away must not leave a saved edit that no one sends.
        withContext(NonCancellable) {
            val wrote = db.transaction(deviceId) {
                Tx(now(), deviceId.get()).apply(block).commit()
            }
            if (wrote) onEdited()
        }
    }

    private inner class Tx(override val now: Long, private val device: String) : EditTx {
        private val puts = LinkedHashMap<String, Put>()
        private val orders = LinkedHashMap<String, List<String>>()

        /** Registers made here already, by [putNote] on a note that had changed. */
        private val made = LinkedHashMap<String, Reg>()

        private fun stored(path: String): Reg? = made[path] ?: db.regs().get(path)?.toReg()

        override fun get(path: String): JsonElement? {
            puts[path]?.let { return if (it.remove) null else it.value ?: JsonNull }
            return stored(path)?.takeIf { Merge.isLive(path, it) }?.value
        }

        override fun put(path: String, value: JsonElement) {
            // JSON has no infinity: one of them would spoil the register and lose the row.
            require(finite(value)) { "not a finite number" }
            puts[path] = Put(path, value)
        }

        override fun remove(path: String) {
            puts[path] = Put(path, null, remove = true)
        }

        override fun arrange(list: String, ids: List<String>) {
            orders[list] = ids.map(Paths::encode)
        }

        override fun putNote(path: String, value: JsonObject, base: Reg?) {
            require(Merge.isNotePath(path)) { "not a note" }
            require(finite(value)) { "not a finite number" }
            val current = stored(path)
            // Read what the editor read: a plain save.
            if (current == null || current == base || textOf(current.value) == textOf(value) ||
                textOf(current.value) == textOf(base?.value)
            ) {
                put(path, value)
                return
            }
            puts.remove(path)
            val stamp = JsonPrimitive(Stamper(now, device).next(current.stamp))
            val before = seen(base)
            val mine = Reg(JsonArray(listOf(stamp, value, counted(before, count(before)))))
            if (!covers(mine, current) && !covers(current, mine)) {
                // Another device wrote meanwhile: the rules of sync keep both.
                val merged = Merge.join(mapOf(path to current), mapOf(path to mine))
                made.putAll(merged.filter { stored(it.key) != it.value })
                return
            }
            // This phone wrote it meanwhile, so the counts cannot tell the two apart. Keep the
            // other text as the copy that sync would make.
            val apart = { reg: Reg, who: String ->
                Reg(JsonArray(listOf(reg.raw[0], reg.value ?: JsonNull, JsonObject(mapOf(who to JsonPrimitive(1))))))
            }
            val copies = Merge.join(mapOf(path to apart(mine, "a")), mapOf(path to apart(current, "b"))) - path
            made.putAll(copies.filter { stored(it.key) == null })
            made[path] = Reg(JsonArray(listOf(stamp, value, counted(seen(current), count(seen(current))))))
        }

        private fun seen(reg: Reg?) = reg?.seen as? JsonObject ?: JsonObject(emptyMap())

        private fun count(seen: JsonObject, of: String = device): Long =
            (seen[of] as? JsonPrimitive)?.content?.toLongOrNull() ?: 0

        private fun counted(seen: JsonObject, from: Long) =
            JsonObject((seen + (device to JsonPrimitive(from + 1))).toSortedMap())

        private fun covers(a: Reg, b: Reg) = seen(b).keys.all { count(seen(a), it) >= count(seen(b), it) }

        /** True when something was written. */
        fun commit(): Boolean {
            val paths = puts.keys + made.keys
            val regs: MutableMap<String, Reg> = paths.mapNotNull { path -> stored(path)?.let { path to it } }.toMap(LinkedHashMap())
            // A list needs all of it: '0' is the character after '/'.
            for (at in orders.keys) regs.putAll(db.regs().range("$at/", "${at}0").toRegs() + made.filterKeys { it.startsWith("$at/") })

            fun apply(edits: List<Put>): Regs = applyEdit(regs, edits, now, device, isDefault)
            var changed = apply(puts.values.toList())
            if (orders.isNotEmpty()) {
                val after = regs + changed
                val arranged = orders.mapNotNull { (at, ids) -> orderPut(after, at, ids, newestFirst(at)) }
                if (arranged.isNotEmpty()) changed = apply(puts.values + arranged)
            }

            val written = made + changed
            if (written.isEmpty()) return false
            db.regs().put(written.toRows())
            for (shard in written.keys.map(Paths::shardOf).toSet()) {
                val s = db.shardState(shard)
                db.setShardState(shard, s.copy(dirty = s.dirty + 1))
            }
            return true
        }
    }
}
