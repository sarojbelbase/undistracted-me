package me.undistracted.sync

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** The sync tables of one profile in memory. A transaction that throws changes nothing. */
class MemoryStore(device: String) : SyncStore {
    data class State(
        val device: String,
        val joined: Boolean = false,
        val regs: Regs = emptyMap(),
        val merged: Map<String, String> = emptyMap(),
        val shards: Map<String, ShardState> = emptyMap(),
    )

    var state = State(device)
    val points = mutableListOf<Pair<String, Regs>>()

    override suspend fun <T> tx(block: (SyncTx) -> T): T {
        val tx = Tx(state)
        val result = block(tx)
        state = tx.state
        return result
    }

    override suspend fun keepPoint(reason: String) {
        points += reason to state.regs
    }

    private class Tx(var state: State) : SyncTx {
        override fun device() = state.device
        override fun setDevice(id: String) { state = state.copy(device = id) }
        override var joined: Boolean
            get() = state.joined
            set(value) { state = state.copy(joined = value) }
        override fun regs() = state.regs
        override fun put(changed: Regs) { state = state.copy(regs = state.regs + changed) }
        override fun drop(paths: Set<String>) { state = state.copy(regs = state.regs - paths) }
        override fun merged() = state.merged
        override fun setMerged(files: Map<String, String>) { state = state.copy(merged = files) }
        override fun shard(name: String) = state.shards[name] ?: ShardState(0, 0, null, null)
        override fun setShard(name: String, s: ShardState) { state = state.copy(shards = state.shards + (name to s)) }
    }
}

private val NOTHING = JsonObject(emptyMap())

/** A phone: its store, a clock that may be wrong and edits made the way the app makes them. */
class Phone(val drive: MemoryDrive, val clock: () -> Long, val newId: () -> String) {
    var store = MemoryStore(newId())
    var skew = 0L
    val regs: Regs get() = store.state.regs

    private fun now() = clock() + skew

    suspend fun edit(vararg puts: Put) = edit(puts.toList())

    suspend fun edit(puts: List<Put>) = store.tx { tx ->
        val changed = applyEdit(tx.regs(), puts, now(), tx.device(), defaultRule(NOTHING, NOTHING))
        tx.put(changed)
        for (name in changed.keys.map(Paths::shardOf).toSet()) {
            val s = tx.shard(name)
            tx.setShard(name, s.copy(dirty = s.dirty + 1))
        }
    }

    suspend fun put(path: String, value: JsonElement) = edit(Put(path, value))
    suspend fun remove(path: String) = edit(Put(path, null, remove = true))
    suspend fun sync() = runRound(drive, store, ::now, newId)

    fun value(path: String): JsonElement? = regs[path]?.takeIf { Merge.isLive(path, it) }?.value
}
