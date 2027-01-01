package me.undistracted.data.sync

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.store.Workspace
import me.undistracted.sync.Drive
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.RoundResult
import me.undistracted.sync.SyncError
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
        if (email == null || !profiles.bind(profileId, email)) throw SyncError("signed_out")
        val ws = profiles.workspace(profileId)
        val notes = if (joined(ws)) emptyMap() else notes(ws)
        try {
            runRound(drive, ws.sync, now, newId)
        } finally {
            // Also when sending failed after the join: the notes were replaced by then.
            withContext(NonCancellable) {
                if (notes.isNotEmpty() && joined(ws)) bringBack(ws, notes)
                profiles.takeLook(profileId)
            }
        }
    }

    private suspend fun joined(ws: Workspace) = ws.sync.tx { it.joined }

    private suspend fun notes(ws: Workspace): Map<String, JsonObject> = buildMap {
        for ((path, reg) in ws.regs.tableNow("n")) {
            val note = reg.value as? JsonObject ?: continue
            if (Merge.isNotePath(path) && textOf(note).isNotBlank()) put(path, note)
        }
    }

    private suspend fun bringBack(ws: Workspace, notes: Map<String, JsonObject>) = ws.edits.edit {
        for ((path, note) in notes) {
            if (textOf(note).trim() in textOf(get(path) as? JsonObject)) continue
            val id = "${Paths.decode(path.substringAfterLast('/'))}-c${newId()}"
            put("${path.substringBeforeLast('/')}/${Paths.encode(id)}", JsonObject(note + ("id" to JsonPrimitive(id))))
        }
    }

    private fun textOf(note: JsonObject?): String = (note?.get("text") as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
}
