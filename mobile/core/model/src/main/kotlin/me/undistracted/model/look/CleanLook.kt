package me.undistracted.model.look

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.model.shared.Shared

// Port of app/theme/look.js: stored look settings may be older than the app.

private val STYLES = setOf("paper", "glass", "retro", "solid")

// Up to 5.3 there was Comic. Adapt went in 5.2.
private val RENAMED = mapOf("comic" to "retro")

private fun JsonObject.text(key: String): String? = (get(key) as? JsonPrimitive)?.takeIf { it.isString }?.content

/** A widget style that exists, whatever was stored. */
fun styleOf(id: String?): String {
    val style = RENAMED[id] ?: id
    return if (style != null && style in STYLES) style else (Shared.defaults.app.text("cardStyle") ?: "paper")
}

fun paletteIdOf(id: String?): String = Shared.palettes.firstOrNull { it.id == id }?.id ?: Shared.palettes.first().id

private fun truthy(e: Any?): Boolean = when (e) {
    null, JsonNull -> false
    is JsonPrimitive -> if (e.isString) e.content.isNotEmpty() else e.content != "false" && e.content.toDoubleOrNull() != 0.0
    else -> true
}

private fun JsonObject.with(vararg pairs: Pair<String, String>): JsonObject =
    JsonObject(this + pairs.map { (k, v) -> k to JsonPrimitive(v) })

private fun tidy(prefs: Any?): Any? {
    val map = prefs as? JsonObject ?: return prefs
    if (!truthy(map["cardStyle"])) return map
    return map.with("cardStyle" to styleOf(map.text("cardStyle")))
}

/** Stored settings with their look in today's words. Only what is there is touched. */
fun cleanLook(state: JsonObject?): JsonObject? {
    if (state == null) return null
    val next = LinkedHashMap(state)
    if ("cardStyle" in state) next["cardStyle"] = JsonPrimitive(styleOf(state.text("cardStyle")))
    if ("palette" in state) next["palette"] = JsonPrimitive(paletteIdOf(state.text("palette")))
    (state["modePrefs"] as? JsonObject)?.let { prefs ->
        val out = LinkedHashMap(prefs)
        for (mode in listOf("light", "dark")) {
            (tidy(prefs[mode]) as? kotlinx.serialization.json.JsonElement)?.let { out[mode] = it }
        }
        next["modePrefs"] = JsonObject(out)
    }
    // For a short while a palette was a background. It is the Solid style now.
    val canvas = state["canvasBg"] as? JsonObject
    if (canvas != null && canvas.text("type") == "theme") {
        next["canvasBg"] = JsonObject(canvas - "palette").with("type" to "solid")
        next["palette"] = JsonPrimitive(paletteIdOf(canvas.text("palette")))
        next["cardStyle"] = JsonPrimitive("solid")
    }
    return JsonObject(next)
}
