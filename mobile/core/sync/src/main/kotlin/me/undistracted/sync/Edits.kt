package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// An edit made in the app, written as what recordEdits in app/sync/merge.js would have found.

/** One change: [value] is now at [path], or with [remove] nothing is. A `null` value is JSON `null`. */
data class Put(val path: String, val value: JsonElement?, val remove: Boolean = false)

/**
 * The registers that [edits] change, and only those. Store them over [regs].
 *
 * Everything the user did at once goes in one call, so its stamps count up as in the
 * extension. Of several edits to one path the last one counts. An order from [orderPut]
 * goes after the edits of its items.
 */
fun applyEdit(
    regs: Regs,
    edits: List<Put>,
    now: Long,
    device: String,
    isDefault: (String, JsonElement?) -> Boolean,
): Regs {
    val recorder = Recorder(regs, device, now)
    for (edit in edits.associateBy { it.path }.values) {
        val path = edit.path
        if (edit.remove) {
            // As in the extension: only what is there can go, and an order is never removed.
            if (!path.endsWith("/${Merge.ORDER}") && Merge.isLive(path, recorder.next[path])) recorder.put(path, null)
        } else {
            val value = edit.value ?: JsonNull
            require(value is JsonObject || !Merge.isNotePath(path)) { "a note is an object, use remove to remove it" }
            recorder.set(path, value, isDefault)
        }
    }
    return recorder.changed.associateWith { recorder.next.getValue(it) }
}

/**
 * The order to write so that the list at [at] shows as [ids] (encoded, as stored on this
 * device), or `null` when it already does. [regs] must already hold the items:
 * `regs + applyEdit(regs, itemEdits, ...)`, then pass the item edits and this one together.
 */
fun orderPut(regs: Regs, at: String, ids: List<String>, newestFirst: Boolean): Put? {
    val current = Merge.orderedIds(regs, at, newestFirst)
    val there = current.toSet()
    val shown = ids.filter { it in there }
    return if (current == shown) null else Put("$at/${Merge.ORDER}", JsonArray(shown.map(::JsonPrimitive)))
}

private val INSTANCE_SUFFIX = Regex("""_\d+_[a-z0-9]+\z""")
private val PROFILE_DEFAULTS = mapOf("name" to "Personal", "color" to "Rose", "icon" to "lotus")

/**
 * `isDefault` of app/sync/map.js: a value nobody chose. [app] and [widgets] are the `app`
 * and `widgets` objects of the shared `defaults.json`.
 */
fun defaultRule(app: JsonObject, widgets: JsonObject): (String, JsonElement?) -> Boolean = rule@{ path, value ->
    val parts = path.split('/')
    val at = parts[0]
    val first = parts.getOrNull(1) ?: return@rule false
    val second = parts.getOrNull(2)
    when {
        at == "s" && first == "notificationTypes" -> JsJson.same(JsonPrimitive(true), value)
        at == "s" -> {
            val known = app[first]
            JsJson.same(if (second == null) known else (known as? JsonObject)?.get(second), value)
        }
        at == "ws" && second != null -> {
            val type = Paths.decode(first).replace(INSTANCE_SUFFIX, "")
            JsJson.same((widgets[type] as? JsonObject)?.get(Paths.decode(second)), value)
        }
        at == "p" -> PROFILE_DEFAULTS[first]?.let { JsJson.same(JsonPrimitive(it), value) } ?: false
        // A blank note is only a place to type.
        at == "n" && second != Merge.ORDER -> jsTrim(Merge.textIn(value)).isEmpty()
        else -> false
    }
}
