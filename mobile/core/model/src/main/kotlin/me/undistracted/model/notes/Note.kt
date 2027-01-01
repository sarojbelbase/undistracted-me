package me.undistracted.model.notes

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/** One note (`n/<widget>/<id>`). [json] keeps the fields this app does not know. */
data class Note(
    val id: String,
    val text: String,
    val updatedAt: Long,
    val json: JsonObject = JsonObject(emptyMap()),
) {
    /** [old] with the fields that changed. A field that reads the same keeps its stored form. */
    fun write(old: JsonObject?): JsonObject {
        val was = old?.let(::read)
        val changed = buildMap {
            if (was?.id != id) put("id", JsonPrimitive(id))
            if (was?.text != text) put("text", JsonPrimitive(text))
            if (was?.updatedAt != updatedAt) put("updatedAt", JsonPrimitive(updatedAt))
        }
        return JsonObject(old.orEmpty() + changed)
    }

    fun toJson(): JsonObject = write(json)

    companion object {
        /** `null` for what the extension takes for no note: no text or no id. */
        fun read(json: JsonObject): Note? {
            val text = (json["text"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
            val id = (json["id"] as? JsonPrimitive)?.content?.takeIf { it.isNotEmpty() } ?: return null
            val at = (json["updatedAt"] as? JsonPrimitive)?.takeIf { !it.isString }
            return Note(id, text, at?.longOrNull ?: at?.doubleOrNull?.toLong() ?: 0, json)
        }
    }
}
