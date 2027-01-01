package me.undistracted.data.store

import android.content.Context
import java.util.concurrent.ConcurrentHashMap
import kotlin.reflect.KClass
import me.undistracted.data.repo.SettingsRepo
import me.undistracted.sync.SyncStore

/** Everything of one profile. Open one for a profile and share it. */
class Workspace(
    val profileId: String,
    internal val db: WorkspaceDb,
    deviceId: DeviceId,
    now: () -> Long,
    keeper: suspend (String) -> Unit,
    onEdited: () -> Unit,
    /** The database could not be opened, so it was set aside and this one is new. */
    val wasReset: Boolean = false,
) {
    val sync: SyncStore = RoomSyncStore(db, deviceId, keeper)
    val edits: Edits = RoomEdits(db, deviceId, now, onEdited)
    val regs = RoomRegReader(db)
    val cache = CacheStore(db.cache())
    val settings = SettingsRepo(edits, regs)

    private val repos = ConcurrentHashMap<KClass<*>, Any>()

    /** One instance per workspace. */
    @Suppress("UNCHECKED_CAST")
    fun <T : Any> repo(key: KClass<T>, make: (Workspace) -> T): T = repos.getOrPut(key) { make(this) } as T

    fun close() = db.close()

    companion object {
        /** Reads files: not for the main thread. */
        fun open(
            context: Context,
            profileId: String,
            deviceId: DeviceId,
            now: () -> Long,
            keeper: suspend (String) -> Unit,
            onEdited: () -> Unit,
        ): Workspace {
            val (db, wasReset) = WorkspaceDb.open(context, profileId, now())
            return Workspace(profileId, db, deviceId, now, keeper, onEdited, wasReset)
        }
    }
}
