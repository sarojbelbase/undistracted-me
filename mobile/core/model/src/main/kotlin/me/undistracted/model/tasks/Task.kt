package me.undistracted.model.tasks

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/** A local task (`tk`) or a Google task. [json] keeps the fields this app does not know. */
data class Task(
    val id: String,
    val title: String,
    val completed: Boolean,
    /** "YYYY-MM-DD" for a local task, RFC 3339 from Google. */
    val due: String?,
    val notes: String?,
    val listId: String,
    val createdAt: Long? = null,
    val updatedAt: Long? = null,
    val json: JsonObject = JsonObject(emptyMap()),
) {
    /** The fields this app knows, as the extension stores them. */
    private fun known(): Map<String, JsonElement> = buildMap {
        put("id", JsonPrimitive(id))
        put("title", JsonPrimitive(title))
        put("completed", JsonPrimitive(completed))
        put("due", JsonPrimitive(due))
        put("notes", JsonPrimitive(notes))
        put("listId", JsonPrimitive(listId))
        createdAt?.let { put("createdAt", JsonPrimitive(it)) }
        updatedAt?.let { put("updatedAt", JsonPrimitive(it)) }
    }

    /** [old] with the fields that changed. A field that reads the same keeps its stored form. */
    fun write(old: JsonObject?): JsonObject {
        val was = old?.let(::read)?.known() ?: return JsonObject((old ?: JsonObject(emptyMap())) + known())
        return JsonObject(old + known().filter { (key, value) -> was[key] != value })
    }

    fun toJson(): JsonObject = write(json)

    companion object {
        /** `null` for an object without an id. */
        fun read(json: JsonObject): Task? {
            val id = json.string("id")?.takeIf { it.isNotEmpty() }
                ?: (json["id"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content?.takeIf { it.isNotEmpty() }
                ?: return null
            return Task(
                id = id,
                title = json.string("title").orEmpty(),
                completed = truthy(json["completed"]),
                due = json.string("due"),
                notes = json.string("notes"),
                listId = json.string("listId").orEmpty(),
                createdAt = json.time("createdAt"),
                updatedAt = json.time("updatedAt"),
                json = json,
            )
        }
    }
}

internal fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

private fun JsonObject.time(key: String): Long? =
    (this[key] as? JsonPrimitive)?.takeIf { !it.isString }?.let { it.longOrNull ?: it.doubleOrNull?.toLong() }

private fun truthy(value: JsonElement?): Boolean = when {
    value == null || value is JsonNull -> false
    value !is JsonPrimitive -> true
    value.isString -> value.content.isNotEmpty()
    else -> value.booleanOrNull ?: (value.doubleOrNull != 0.0)
}
