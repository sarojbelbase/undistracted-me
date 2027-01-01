package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.floor

/**
 * This device joins an account that already has a setup: that setup is taken over, and your
 * own content is added to it. The `joinAccount` of app/sync/map.js, for registers.
 *
 * Gives what to merge into the account's registers: content of [local] and the widgets that
 * hold some, stamped older than any real edit. Everything else in [local] is to be dropped.
 * The profile look (`p/`) is not in it: a chosen one is an edit like any other.
 */
fun joinAccount(local: Regs, device: String, now: Long): Regs {
    val live = local.filter { (path, reg) -> !path.endsWith("/${Merge.ORDER}") && Merge.isLive(path, reg) }
    val holders = holders(live)
    // Of what can be kept, only a blank note is a default, so no tables are needed.
    val nothing = JsonObject(emptyMap())
    val isDefault = defaultRule(nothing, nothing)
    val keep = LinkedHashMap<String, Reg>()
    for ((path, reg) in live) {
        if (!Paths.isContent(path) && path !in holders) continue
        val value = reg.value ?: JsonNull
        if (isDefault(path, value)) continue
        val ms = if (path.startsWith("w/")) now else updatedAt(value as? JsonObject)
        val stamp = JsonPrimitive(Stamps.oldest(device, ms))
        keep[path] = Reg(JsonArray(if (path.startsWith("n/")) listOf(stamp, value, nothing) else listOf(stamp, value)))
    }
    return keep
}

/** Widgets that hold content, which must not vanish with a layout. */
private fun holders(live: Regs): Set<String> = live.entries.mapNotNullTo(mutableSetOf()) { (path, reg) ->
    val parts = path.split('/')
    val at = parts[0]
    val holds = !parts.getOrNull(2).isNullOrEmpty() && (at == "x" || (at == "n" && jsTrim(Merge.textOf(reg)).isNotEmpty()))
    if (holds) "w/${parts[1]}" else null
}

private fun updatedAt(value: JsonObject?): Long =
    (value?.get("updatedAt") as? JsonPrimitive)?.content?.toDoubleOrNull()?.let { floor(it).toLong() } ?: 0
