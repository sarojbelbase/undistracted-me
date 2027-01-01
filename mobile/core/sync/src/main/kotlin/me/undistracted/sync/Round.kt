package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

data class DriveFile(val id: String, val name: String, val md5: String, val at: Long, val size: Long = 0)

data class DriveSaved(val id: String, val md5: String)

/** [code]: signed_out, no_access, full, offline, newer or legacy_only. */
class SyncError(val code: String) : Exception(code)

/** The app data folder. [read] and [update] give `null` when the file is gone. */
interface Drive {
    suspend fun list(): List<DriveFile>
    suspend fun read(id: String): String?
    suspend fun create(name: String, text: String): DriveSaved
    suspend fun update(id: String, text: String): DriveSaved?
    suspend fun remove(id: String)
}

/** [dirty] counts edits, [sent] is the count last sent. Not equal: there is something to send. */
data class ShardState(val dirty: Long, val sent: Long, val fileId: String?, val nonce: String?)

/** One transaction on the sync tables of a profile. */
interface SyncTx {
    fun device(): String
    fun setDevice(id: String)
    var joined: Boolean
    fun regs(): Regs
    fun put(changed: Regs)
    fun drop(paths: Set<String>)
    /** Files already merged: file id to md5. */
    fun merged(): Map<String, String>
    fun setMerged(files: Map<String, String>)
    fun shard(name: String): ShardState
    fun setShard(name: String, s: ShardState)
}

interface SyncStore {
    suspend fun <T> tx(block: (SyncTx) -> T): T

    /**
     * Put an earlier version aside. [reason] is `join` or `daily`. A `daily` one is kept only
     * when the last one is more than a day old.
     */
    suspend fun keepPoint(reason: String)
}

/** [changed]: paths that show something else now. [sent]: shard files written. */
data class RoundResult(val changed: Set<String>, val sent: Int)

private const val FORMAT = 1
private val FILE = Regex("""um5\.([a-z0-9]+)\.([a-z]+)\.json""")
private val OLD_FILE = Regex(
    """undistracted-me-sync-v4-(settings|layout|data|focus|pocket)\.json|undistracted-me-sync\.json|undistracted-me-note-.+\.json""",
)

/** Past this many files, old devices are folded into this one's files. */
private const val MANY_FILES = 40
private const val LONG_UNUSED_MS = 90L * 24 * 60 * 60 * 1000

private class Ours(val file: DriveFile, val device: String, val shard: String)

/** The sync record as the round found it. */
private class Record(
    val device: String,
    val joined: Boolean,
    val merged: Map<String, String>,
    val shards: Map<String, ShardState>,
)

private class News(
    val regs: Regs,
    val merged: Map<String, String>,
    /** Files of ours that were created, but the answer never arrived: shard to id and nonce. */
    val adopted: Map<String, Pair<String, String?>>,
    /** Second files in our name. */
    val extra: List<String>,
    /** A file in our name that we did not write: this phone was copied. */
    val cloned: Boolean,
)

/**
 * One round of sync, the `runCycle` of app/sync/cycle.js: get what is new, merge it and send
 * what changed here. Each device writes only its own files (`um5.<device>.<shard>.json`) and
 * reads everyone else's, so no write can be lost. Edits are registers already, so the merge
 * is one transaction that no edit can slip into.
 *
 * Throws [SyncError]. One round at a time for a profile.
 */
suspend fun runRound(drive: Drive, store: SyncStore, now: () -> Long, newId: () -> String): RoundResult {
    val files = drive.list()
    val ours = files.mapNotNull { file ->
        FILE.matchEntire(file.name)?.let { Ours(file, it.groupValues[1], it.groupValues[2]) }
    }
    val record = store.tx { tx ->
        Record(tx.device(), tx.joined, tx.merged(), Paths.SHARDS.associateWith(tx::shard))
    }
    // The phone does not read the old format: the computer has to bring it over first.
    if (!record.joined && ours.isEmpty() && files.any { OLD_FILE.matches(it.name) }) throw SyncError("legacy_only")
    val news = readNews(drive, ours, record)

    // Would something that is here show differently? Then keep what is here first.
    val differs = store.tx { tx ->
        val local = tx.regs()
        shownDiff(local, merge(local, tx.joined, news.regs, tx.device().ifEmpty { "0" }, now()).regs).isNotEmpty()
    }
    if (differs) store.keepPoint(if (record.joined) "daily" else "join")

    val plan = store.tx { tx -> apply(tx, files, ours, news, now(), newId) }
    for (shard in Paths.SHARDS) {
        if (shard in plan.send) send(drive, store, shard, now, newId)
    }
    for (id in plan.remove) drive.remove(id)
    return RoundResult(plan.changed, plan.send.size)
}

/** Read every file that changed since the last round. */
private suspend fun readNews(drive: Drive, ours: List<Ours>, record: Record): News {
    var regs: Regs = emptyMap()
    val merged = LinkedHashMap<String, String>()
    val adopted = LinkedHashMap<String, Pair<String, String?>>()
    val extra = mutableListOf<String>()
    var cloned = false

    for (our in ours) {
        val file = our.file
        val known = record.merged[file.id]
        if (!known.isNullOrEmpty() && known == file.md5) {
            merged[file.id] = known
            continue
        }
        val text = drive.read(file.id) ?: continue // removed in between
        val data = parseFile(text) ?: continue // broken: tried again next time
        val theirs = data["regs"] as? JsonObject ?: continue
        val version = (data["v"] as? JsonPrimitive)?.content?.toDoubleOrNull()
        if (version != null && version > FORMAT) throw SyncError("newer")
        merged[file.id] = file.md5
        regs = Merge.join(regs, registers(theirs))

        if (our.device != record.device) continue
        val mine = record.shards[our.shard] ?: continue
        val nonce = (data["nonce"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
        val id = mine.fileId ?: adopted[our.shard]?.first
        when {
            mine.fileId == file.id && mine.nonce != nonce -> cloned = true
            id == null -> adopted[our.shard] = file.id to nonce
            id != file.id -> extra += file.id
        }
    }
    return News(regs, merged, adopted, extra, cloned)
}

private fun parseFile(text: String): JsonObject? = try {
    JsJson.parse(text) as? JsonObject
} catch (_: IllegalArgumentException) {
    null
}

/** What is not an array with a stamp is not a register. */
private fun registers(json: JsonObject): Regs = buildMap {
    for ((path, raw) in json) {
        if (raw is JsonArray && raw.firstOrNull() is JsonPrimitive) put(path, Reg(raw))
    }
}

private class Merged(
    val regs: Regs,
    /** Paths whose shards have something to send. */
    val toSend: Collection<String>,
    /** The first sync of an account with files: what waited to be sent before is replaced. */
    val tookOver: Boolean = false,
)

/** What came in, merged with what is here. */
private fun merge(local: Regs, joined: Boolean, incoming: Regs, device: String, now: Long): Merged {
    if (joined) return Merged(Merge.join(local, incoming), emptyList())
    // Nothing to join: everything here is news to the account.
    if (incoming.isEmpty()) return Merged(local, local.keys)

    val keep = joinAccount(local, device, now)
    val recorder = Recorder(Merge.join(incoming, keep), device, now)
    val nothing = JsonObject(emptyMap())
    val isDefault = defaultRule(nothing, nothing)
    // A name chosen for this profile is an edit like any other.
    for ((path, reg) in local) {
        val value = reg.value
        if (path.startsWith("p/") && value != null && Merge.isLive(path, reg) && !isDefault(path, value)) {
            recorder.set(path, value, isDefault)
        }
    }
    return Merged(recorder.next, keep.keys + recorder.changed, tookOver = true)
}

/** Paths that show something else in [after] than in [before]. A stamp alone shows nothing. */
private fun shownDiff(before: Regs, after: Regs): Set<String> {
    fun shown(regs: Regs, path: String) = regs[path]?.takeIf { Merge.isLive(path, it) }?.value
    return (before.keys + after.keys).filterTo(mutableSetOf()) { !JsJson.same(shown(before, it), shown(after, it)) }
}

private class Plan(val changed: Set<String>, val send: Set<String>, val remove: List<String>)

/** The merge and everything it decides, in one transaction. */
private fun apply(
    tx: SyncTx,
    files: List<DriveFile>,
    ours: List<Ours>,
    news: News,
    now: Long,
    newId: () -> String,
): Plan {
    var device = tx.device()
    if (device.isEmpty()) {
        device = newId()
        tx.setDevice(device)
    }
    val local = tx.regs()
    val merged = merge(local, tx.joined, news.regs, device, now)
    val regs = Merge.forgetOld(merged.regs, now)
    tx.put(regs.filter { (path, reg) -> local[path] != reg })
    tx.drop(local.keys - regs.keys)
    tx.setMerged(news.merged)
    tx.joined = true

    val shards = LinkedHashMap(Paths.SHARDS.associateWith(tx::shard))
    val dirty = mutableSetOf<String>()
    if (merged.tookOver) {
        for ((name, s) in shards) shards[name] = s.copy(sent = s.dirty)
    }
    merged.toSend.forEach { dirty += Paths.shardOf(it) }
    for ((name, file) in news.adopted) {
        shards[name] = shards.getValue(name).copy(fileId = file.first, nonce = file.second)
    }
    if (news.cloned) {
        tx.setDevice(newId())
        for ((name, s) in shards) shards[name] = s.copy(fileId = null, nonce = null)
        dirty += Paths.SHARDS
    }
    // Gone from Drive: put it back.
    val there = files.mapTo(mutableSetOf()) { it.id }
    for ((name, s) in shards) {
        if (s.fileId != null && s.fileId !in there) {
            shards[name] = s.copy(fileId = null, nonce = null)
            dirty += name
        }
    }
    val fold = if (files.size <= MANY_FILES) {
        emptyList()
    } else {
        ours.filter { it.device != tx.device() && it.file.id in news.merged && now - it.file.at > LONG_UNUSED_MS }
    }
    // Everything in them is in ours by now. It has to be sent before they go.
    for (old in fold) {
        if (old.shard in Paths.SHARDS) dirty += old.shard else dirty += Paths.SHARDS
    }
    if (news.extra.isNotEmpty()) dirty += Paths.SHARDS

    val send = mutableSetOf<String>()
    val filled = regs.keys.mapTo(mutableSetOf(), Paths::shardOf)
    for ((name, before) in shards) {
        var s = if (name in dirty) before.copy(dirty = before.dirty + 1) else before
        if (s.dirty != s.sent) {
            if (name in filled) send += name else s = s.copy(sent = s.dirty)
        }
        tx.setShard(name, s)
    }
    return Plan(shownDiff(local, regs), send, news.extra + fold.map { it.file.id })
}

/** Write one of this device's own files. */
private suspend fun send(drive: Drive, store: SyncStore, shard: String, now: () -> Long, newId: () -> String) {
    val nonce = newId()
    val (device, text, state) = store.tx { tx ->
        val device = tx.device()
        val regs = tx.regs().filterKeys { Paths.shardOf(it) == shard }
        val body = JsonObject(
            linkedMapOf(
                "v" to JsonPrimitive(FORMAT),
                "device" to JsonPrimitive(device),
                "nonce" to JsonPrimitive(nonce),
                "at" to JsonPrimitive(now()),
                "regs" to JsonObject(regs.mapValues { it.value.raw }),
            ),
        )
        val state = tx.shard(shard)
        // Saved first: if the answer gets lost, the file is still known to be ours.
        tx.setShard(shard, state.copy(nonce = nonce))
        Triple(device, JsJson.write(body), state)
    }
    val saved = state.fileId?.let { drive.update(it, text) } ?: drive.create("um5.$device.$shard.json", text)
    store.tx { tx ->
        // Edits made while sending are counted past `state.dirty`, so the next round sends them.
        tx.setShard(shard, tx.shard(shard).copy(sent = state.dirty, fileId = saved.id, nonce = nonce))
        tx.setMerged(tx.merged() + (saved.id to saved.md5))
    }
}
