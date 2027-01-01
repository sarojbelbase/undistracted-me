package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** A list as it is stored on a device: its ids in the order shown. */
data class Listed(val at: String, val ids: List<String>, val newestFirst: Boolean = false)

/** What is stored now. Only a path under [covered] can be found missing. */
class Local(
    val values: Map<String, JsonElement>,
    val covered: List<String> = emptyList(),
    val lists: List<Listed> = emptyList(),
    val isDefault: (String, JsonElement) -> Boolean = { _, _ -> false },
)

/** [changed] holds the touched paths. */
data class Recorded(val regs: Regs, val changed: List<String>)

/**
 * The merge rules, ported from app/sync/merge.js. Pure: no storage, no network, no clock.
 *
 * Two devices may merge in any order, any number of times, and end up with the same thing.
 * The newest stamp wins, except for notes: two texts written without knowing of each other
 * are both kept.
 */
object Merge {
    /** Removed pieces are remembered this long, so an old device cannot bring them back. */
    const val KEEP_REMOVED_MS = 365L * 24 * 60 * 60 * 1000
    const val ORDER = "~"
    private const val NOTE = "n/"

    fun isNotePath(path: String): Boolean = path.startsWith(NOTE) && !path.endsWith("/$ORDER")

    /** Is the piece at this path there? */
    fun isLive(path: String, reg: Reg?): Boolean =
        reg != null && if (isNotePath(path)) !noteGone(reg) else !reg.isRemoved

    /** Both merged. Neither is changed. */
    fun join(a: Regs, b: Regs): Regs {
        val out = LinkedHashMap(a)
        val queue = ArrayDeque(b.map { it.key to it.value })
        while (queue.isNotEmpty()) {
            val (path, theirs) = queue.removeFirst()
            val ours = out[path]
            if (ours == null) {
                out[path] = theirs
            } else if (isNotePath(path)) {
                val (reg, copy) = mergeNote(path, ours, theirs)
                out[path] = reg
                if (copy != null) queue.addLast(copy)
            } else {
                out[path] = newest(ours, theirs)
            }
        }
        return out
    }

    /** Ids in a list, in order: as last arranged, then anything it did not know of. */
    fun orderedIds(regs: Regs, at: String, newestFirst: Boolean): List<String> {
        val prefix = "$at/"
        val order = prefix + ORDER
        val live = LinkedHashMap<String, String>()
        for ((path, reg) in regs) {
            if (!path.startsWith(prefix) || path == order || !isLive(path, reg)) continue
            val id = path.substring(prefix.length)
            if ('/' !in id) live[id] = reg.stamp
        }
        val known = (regs[order]?.value as? JsonArray).orEmpty()
            .mapNotNull { (it as? JsonPrimitive)?.takeIf { id -> id.isString }?.content }
            .filter { it in live }
        val listed = known.toSet()
        val extra = live.entries.filter { it.key !in listed }
            .sortedWith(compareBy<Map.Entry<String, String>> { it.value }.thenBy { it.key })
            .map { it.key }
        return if (newestFirst) extra.asReversed() + known else known + extra
    }

    /** Record what changed on this device since the last time. */
    fun recordEdits(regs: Regs, local: Local, device: String, now: Long): Recorded {
        val recorder = Recorder(regs, device, now)
        for ((path, value) in local.values) recorder.set(path, value, local.isDefault)

        for ((path, reg) in regs) {
            if (path in local.values || path.endsWith("/$ORDER") || !isLive(path, reg)) continue
            if (local.covered.any { path.startsWith(it) }) recorder.put(path, null)
        }

        for (list in local.lists) {
            val current = orderedIds(recorder.next, list.at, list.newestFirst)
            val there = current.toSet()
            val shown = list.ids.filter { it in there }
            if (current != shown) recorder.put("${list.at}/$ORDER", JsonArray(shown.map(::JsonPrimitive)))
        }
        return Recorded(recorder.next, recorder.changed)
    }

    /** Forget removals old enough that no device can still disagree. */
    fun forgetOld(regs: Regs, now: Long): Regs {
        val limit = now - KEEP_REMOVED_MS
        val kept = regs.filter { (path, reg) ->
            isLive(path, reg) || path.endsWith("/$ORDER") || Stamps.time(reg.stamp) > limit
        }
        return if (kept.size == regs.size) regs else kept
    }

    // One register

    /** Same stamp, different value: only a restored or copied device does that. */
    private fun tieBreak(a: Reg, b: Reg) = if (JsJson.write(a.raw) >= JsJson.write(b.raw)) a else b

    private fun newest(a: Reg, b: Reg): Reg {
        val x = a.stamp
        val y = b.stamp
        return if (x == y) tieBreak(a, b) else if (x > y) a else b
    }

    internal fun textIn(value: JsonElement?): String {
        val text = (value as? JsonObject)?.get("text") as? JsonPrimitive
        return if (text == null || text is JsonNull) "" else text.content
    }

    internal fun textOf(reg: Reg) = textIn(reg.value)

    /** A removed note keeps what it had seen too: `[stamp, null, seen]`. */
    private fun noteGone(reg: Reg) = reg.value.let { it == null || it is JsonNull }

    internal fun noteSeen(reg: Reg) = reg.seen as? JsonObject ?: JsonObject(emptyMap())

    internal fun count(n: JsonElement?): Long = (n as? JsonPrimitive)?.content?.toDoubleOrNull()?.toLong() ?: 0

    internal fun joinSeen(a: JsonObject, b: JsonObject): JsonObject {
        val out = a.toMutableMap()
        for ((device, n) in b) {
            val ours = out[device]
            if (ours == null || count(n) > count(ours)) out[device] = n
        }
        return JsonObject(out.keys.sorted().associateWith { out.getValue(it) })
    }

    /** Does the edit that has [a] build on everything in [b]? */
    private fun covers(a: JsonObject, b: JsonObject) = b.all { (device, n) -> count(a[device]) >= count(n) }

    private fun hash(text: String): String =
        text.fold(5381u) { h, c -> h * 33u + c.code.toUInt() }.toString(36)

    /** Two versions of a note, and a copy for a text that lost and must not disappear. */
    private fun mergeNote(path: String, a: Reg, b: Reg): Pair<Reg, Pair<String, Reg>?> {
        val seenA = noteSeen(a)
        val seenB = noteSeen(b)
        val aKnowsB = covers(seenA, seenB)
        val bKnowsA = covers(seenB, seenA)
        if (aKnowsB && !bKnowsA) return a to null
        if (bKnowsA && !aKnowsB) return b to null
        if (aKnowsB) return newest(a, b) to null // the same edit

        // Neither knew of the other. An edit beats a removal, then the newest wins.
        val aWins = if (noteGone(a) != noteGone(b)) !noteGone(a) else newest(a, b).raw === a.raw
        val winner = if (aWins) a else b
        val loser = if (aWins) b else a
        val reg = Reg(JsonArray(listOf(winner.raw[0], winner.value ?: JsonNull, joinSeen(seenA, seenB))))
        val lost = if (noteGone(loser)) "" else jsTrim(textOf(loser))
        if (lost.isEmpty() || lost in textOf(winner)) return reg to null
        val note = loser.value as JsonObject
        val id = "${(note["id"] as? JsonPrimitive)?.content ?: "undefined"}-c${hash(loser.stamp)}"
        val copyPath = "${path.substring(0, path.lastIndexOf('/'))}/${encodeURIComponent(id)}"
        val copy = JsonObject(note + ("id" to JsonPrimitive(id)))
        return reg to (copyPath to Reg(JsonArray(listOf(loser.raw[0], copy, JsonObject(emptyMap())))))
    }
}

/** Writes one batch of edits over [regs]: the `put` of recordEdits, shared with [applyEdit]. */
internal class Recorder(regs: Regs, private val device: String, now: Long) {
    val next = LinkedHashMap(regs)
    val changed = mutableListOf<String>()
    private val stamper = Stamper(now, device)

    /** [value] `null` removes. */
    fun put(path: String, value: JsonElement?) {
        val before = next[path]
        val at = JsonPrimitive(stamper.next(before?.stamp))
        val raw = if (Merge.isNotePath(path)) {
            val seen = before?.let(Merge::noteSeen) ?: JsonObject(emptyMap())
            val mine = JsonObject(mapOf(device to JsonPrimitive(Merge.count(seen[device]) + 1)))
            listOf(at, value ?: JsonNull, Merge.joinSeen(seen, mine))
        } else {
            listOfNotNull(at, value)
        }
        next[path] = Reg(JsonArray(raw))
        changed += path
    }

    /** [put], unless it says nothing new. */
    fun set(path: String, value: JsonElement, isDefault: (String, JsonElement) -> Boolean) {
        val reg = next[path]
        if (reg != null && sameAsKnown(path, reg, value)) return
        // A default nobody chose is not an edit: it must not beat a real choice.
        if (reg == null && isDefault(path, value)) return
        put(path, value)
    }

    private fun sameAsKnown(path: String, reg: Reg, value: JsonElement) =
        Merge.isLive(path, reg) &&
            if (Merge.isNotePath(path)) Merge.textOf(reg) == Merge.textIn(value) else JsJson.same(reg.value, value)
}
