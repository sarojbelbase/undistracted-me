package me.undistracted.data.sync

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.store.isDefault
import me.undistracted.sync.Drive
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Put
import me.undistracted.sync.Regs
import me.undistracted.sync.RoundResult
import me.undistracted.sync.SyncError
import me.undistracted.sync.SyncStore
import me.undistracted.sync.SyncTx
import me.undistracted.sync.applyEdit
import me.undistracted.sync.runRound

/**
 * Every round of a profile goes through here, the first one above all.
 *
 * The round itself takes over the setup of an account that has files, adds what was made on
 * this phone and keeps an earlier version first. On top of that: only the account the profile
 * belongs to is ever synced, a note of the phone that an account note of the same id replaces
 * comes back as a copy and the look of the account reaches the list of profiles.
 */
class FirstSync(private val profiles: ProfileRepo, private val now: () -> Long, private val newId: () -> String) {
    /** [drive] is the one of this profile's account. Throws [SyncError]. */
    suspend fun round(profileId: String, drive: Drive): RoundResult = profiles.locked(profileId) {
        val email = profiles.accountOf(profileId)
        if (email == null || !profiles.changing { bind(profileId, email) }) throw SyncError("signed_out")
        val store = KeepingNotes(profiles.workspace(profileId).sync)
        try {
            runRound(drive, store, now, newId)
        } finally {
            // Also when sending failed after the join.
            withContext(NonCancellable) {
                if (store.copied) profiles.edited(profileId)
                profiles.takeLook(profileId)
            }
        }
    }

    /** Makes the copies inside the transaction that joins the account, so they are there or the join is not. */
    private inner class KeepingNotes(private val store: SyncStore) : SyncStore by store {
        var copied = false

        override suspend fun <T> tx(block: (SyncTx) -> T): T = store.tx { tx ->
            if (tx.joined) return@tx block(tx)
            val mine = notes(tx.regs())
            val result = block(tx)
            if (tx.joined && bringBack(tx, mine)) copied = true
            result
        }
    }

    private fun notes(regs: Regs): Map<String, JsonObject> = buildMap {
        for ((path, reg) in regs) {
            val note = reg.value as? JsonObject ?: continue
            if (Merge.isNotePath(path) && Merge.isLive(path, reg) && textOf(note).isNotBlank()) put(path, note)
        }
    }

    /** True when a note of the phone had to be saved as a copy. */
    private fun bringBack(tx: SyncTx, mine: Map<String, JsonObject>): Boolean {
        val regs = tx.regs()
        val copies = mine.mapNotNull { (path, note) ->
            val theirs = regs[path]?.takeIf { Merge.isLive(path, it) }?.value as? JsonObject
            if (textOf(note).trim() in textOf(theirs)) return@mapNotNull null
            val id = "${Paths.decode(path.substringAfterLast('/'))}-c${newId()}"
            Put("${path.substringBeforeLast('/')}/${Paths.encode(id)}", JsonObject(note + ("id" to JsonPrimitive(id))))
        }
        if (copies.isEmpty()) return false
        val made = applyEdit(regs, copies, now(), tx.device(), isDefault)
        tx.put(made)
        for (shard in made.keys.map(Paths::shardOf).toSet()) {
            val s = tx.shard(shard)
            tx.setShard(shard, s.copy(dirty = s.dirty + 1))
        }
        return true
    }

    private fun textOf(note: JsonObject?): String = (note?.get("text") as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
}
