package me.undistracted.data.sync

import android.content.Context
import java.io.File
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.data.store.toRegs
import me.undistracted.model.shared.Shared
import me.undistracted.sync.JsJson
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Reg
import me.undistracted.sync.Regs

/** An earlier version. [at] is also its id. [reason] is `join`, `daily` or `restore`. */
data class Point(val at: Long, val reason: String)

private const val MAX_POINTS = 5
private const val DAY_MS = 24L * 60 * 60 * 1000
private const val END = ".json.gz"

/**
 * Earlier versions of one profile: all its registers, packed, in files Android does not back
 * up. `keepPoint` and `restorePoint` of app/sync/live.js.
 */
class Points(context: Context, private val ws: Workspace, private val now: () -> Long) {
    private val folder = folder(context, ws.profileId)
    private val lock = Mutex()

    /** Newest first. */
    suspend fun list(): List<Point> = withContext(Dispatchers.IO) { stored().map { it.first } }

    /** A `daily` one is kept only when a day has passed since the last `join` or `daily`. */
    suspend fun keep(reason: String) = lock.withLock {
        withContext(Dispatchers.IO) {
            val old = stored()
            val at = maxOf(now(), (old.firstOrNull()?.first?.at ?: 0) + 1)
            val recent = old.any { it.first.reason != "restore" && at - it.first.at < DAY_MS }
            if (reason != "daily" || !recent) {
                val regs = JsonObject(registers().mapValues { it.value.raw })
                check(folder.isDirectory || folder.mkdirs()) { "cannot keep an earlier version" }
                val part = File(folder, "part")
                GZIPOutputStream(part.outputStream()).use { it.write(JsJson.write(regs).encodeToByteArray()) }
                check(part.renameTo(File(folder, "$at-$reason$END"))) { "cannot keep an earlier version" }
                stored().drop(MAX_POINTS).forEach { it.second.delete() }
            }
        }
    }

    /**
     * Go back to the version [id]. To sync this is an edit like any other, so the other devices
     * follow. What is here now is kept as a version first. False when there is no such version.
     */
    suspend fun restore(id: Long): Boolean {
        val then = withContext(Dispatchers.IO) { stored().firstOrNull { it.first.at == id }?.let { read(it.second) } }
            ?: return false
        val current = withContext(Dispatchers.IO) { registers() }
        keep("restore")

        // Only a list the version knows can lose what came later, as in the extension.
        val covered = then.keys.mapTo(mutableSetOf()) { it.substringBeforeLast('/') }
        val lists = Shared.sync.lists.mapTo(mutableSetOf("w")) { it.at }
        ws.edits.edit {
            for ((path, reg) in then) {
                if (restorable(path) && live(path, reg)) put(path, reg.value ?: JsonNull)
            }
            for ((path, reg) in current) {
                if (!restorable(path) || !live(path, reg) || live(path, then[path])) continue
                when (val table = path.substringBefore('/')) {
                    "s" -> default(path)?.let { put(path, it) } ?: run { if (path.startsWith("s/notchOptions/")) remove(path) }
                    "k" -> if (then.isNotEmpty()) remove(path)
                    "pm", "sm" -> Unit
                    else -> if (path.substringBeforeLast('/') in covered || (table == "w" && table in covered)) remove(path)
                }
            }
            for (at in covered) {
                if (at.substringBefore('/') !in lists && at.substringBefore('/') !in setOf("x", "n")) continue
                val newestFirst = at.startsWith("x/") || Shared.sync.lists.any { it.at == at && it.newestFirst }
                val ids = Merge.orderedIds(then, at, newestFirst)
                if (ids.isNotEmpty()) arrange(at, ids.map(Paths::decode))
            }
        }
        return true
    }

    /** The phone never writes a layout. The profile look is not part of a version. */
    private fun restorable(path: String) =
        path.substringBefore('/').let { it != "l" && it != "p" } && !path.endsWith("/${Merge.ORDER}")

    private fun live(path: String, reg: Reg?) = Merge.isLive(path, reg)

    private fun default(path: String) = path.split('/').let { parts ->
        val known = Shared.defaults.app[Paths.decode(parts[1])]
        if (parts.size == 2) known else (known as? JsonObject)?.get(Paths.decode(parts[2]))
    }

    private fun registers(): Regs = ws.db.regs().all().toRegs()

    private fun stored(): List<Pair<Point, File>> = folder.listFiles().orEmpty()
        .mapNotNull { file ->
            val name = file.name.takeIf { it.endsWith(END) }?.removeSuffix(END) ?: return@mapNotNull null
            val at = name.substringBefore('-').toLongOrNull() ?: return@mapNotNull null
            Point(at, name.substringAfter('-')) to file
        }
        .sortedByDescending { it.first.at }

    private fun read(file: File): Regs? = try {
        val json = JsJson.parse(GZIPInputStream(file.inputStream()).use { it.readBytes().decodeToString() }) as? JsonObject
        json?.let { all ->
            buildMap {
                for ((path, raw) in all) if (raw is JsonArray && raw.firstOrNull() is JsonPrimitive) put(path, Reg(raw))
            }
        }
    } catch (_: java.io.IOException) {
        null
    } catch (_: IllegalArgumentException) {
        null
    }

    companion object {
        fun folder(context: Context, profileId: String) = File(context.noBackupFilesDir, "points/$profileId")
    }
}
