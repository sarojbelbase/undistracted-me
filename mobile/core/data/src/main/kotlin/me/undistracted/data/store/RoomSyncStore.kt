package me.undistracted.data.store

import java.util.concurrent.Callable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.sync.JsJson
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Reg
import me.undistracted.sync.Regs
import me.undistracted.sync.ShardState
import me.undistracted.sync.SyncStore
import me.undistracted.sync.SyncTx

private const val DEVICE = "device"
private const val JOINED = "joined"

/** SQLite takes a limited number of values in one statement. */
private const val AT_ONCE = 900

/** `null` for a row that is broken. It stays in the database. */
internal fun RegRow.toReg(): Reg? {
    val array = try {
        JsJson.parse(raw) as? JsonArray
    } catch (_: IllegalArgumentException) {
        null
    }
    return array?.takeIf { (it.firstOrNull() as? JsonPrimitive)?.isString == true }?.let(::Reg)
}

internal fun List<RegRow>.toRegs(): Regs = buildMap {
    for (row in this@toRegs) row.toReg()?.let { put(row.path, it) }
}

internal fun Regs.toRows(): List<RegRow> = map { (path, reg) ->
    RegRow(path, path.substringBefore('/'), reg.stamp, JsJson.write(reg.raw), Merge.isLive(path, reg))
}

/**
 * One transaction on a profile database. Each one first checks who wrote the database: a
 * restored backup holds another device id, and then it keeps `joined`, forgets the files and
 * nonces and has all shards to send under the id of this phone.
 */
internal suspend fun <T> WorkspaceDb.transaction(deviceId: DeviceId, block: () -> T): T = withContext(Dispatchers.IO) {
    runInTransaction(
        Callable {
            val id = deviceId.get()
            val wrote = sync().meta(DEVICE)
            if (wrote != id) {
                if (wrote != null) {
                    for (name in Paths.SHARDS) {
                        val s = shardState(name)
                        setShardState(name, s.copy(dirty = s.dirty + 1, fileId = null, nonce = null))
                    }
                }
                sync().setMeta(MetaRow(DEVICE, id))
            }
            block()
        },
    )
}

internal fun WorkspaceDb.shardState(name: String): ShardState =
    sync().shard(name)?.let { ShardState(it.dirty, it.sent, it.fileId, it.nonce) } ?: ShardState(0, 0, null, null)

internal fun WorkspaceDb.setShardState(name: String, s: ShardState) =
    sync().setShard(ShardRow(name, s.dirty, s.sent, s.fileId, s.nonce))

/** The sync tables of a profile. [keeper] puts an earlier version aside, see [SyncStore.keepPoint]. */
class RoomSyncStore(
    private val db: WorkspaceDb,
    private val deviceId: DeviceId,
    private val keeper: suspend (String) -> Unit,
) : SyncStore {
    override suspend fun <T> tx(block: (SyncTx) -> T): T = db.transaction(deviceId) { block(Tx()) }

    override suspend fun keepPoint(reason: String) = keeper(reason)

    private inner class Tx : SyncTx {
        override fun device() = deviceId.get()

        override fun setDevice(id: String) {
            deviceId.set(id)
            db.sync().setMeta(MetaRow(DEVICE, id))
        }

        override var joined: Boolean
            get() = db.sync().meta(JOINED) == "1"
            set(value) = db.sync().setMeta(MetaRow(JOINED, if (value) "1" else "0"))

        override fun regs() = db.regs().all().toRegs()

        override fun put(changed: Regs) = db.regs().put(changed.toRows())

        override fun drop(paths: Set<String>) = paths.chunked(AT_ONCE).forEach(db.regs()::delete)

        override fun merged() = db.sync().files().associate { it.id to it.md5 }

        override fun setMerged(files: Map<String, String>) {
            db.sync().clearFiles()
            db.sync().addFiles(files.map { DriveFileRow(it.key, it.value) })
        }

        override fun shard(name: String) = db.shardState(name)

        override fun setShard(name: String, s: ShardState) = db.setShardState(name, s)
    }
}
