package me.undistracted.model.pocket

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull
import me.undistracted.model.countdown.text

// Pocket items (`pi`), folders (`pf`) and the data the widget and the library need. The names and
// limits are those of app/widgets/pocket/constants.js and utils.js.

const val MAX_TEXT_LENGTH = 20_000
const val MAX_FOLDER_NAME_LENGTH = 24

/** A tombstone is kept this long, as in app/widgets/pocket/utils.js. */
const val TOMBSTONE_TTL_MS = 30L * 24 * 60 * 60 * 1000

val KINDS: List<String> = listOf("link", "sentence", "paragraph", "code")

/** The folder swatches. `slate` is the grey one, which a new folder never takes. */
val FOLDER_COLORS: List<String> = listOf("slate", "blue", "mint", "amber", "rose", "violet")

/** JavaScript truth for a stored time: `null` and `0` are no time. */
internal fun Long?.truthy(): Boolean = this != null && this != 0L

/** One saved text or link. [json] keeps the fields this app does not know. */
data class PocketItem(
    val id: String,
    val kind: String,
    val text: String,
    val title: String,
    val host: String,
    val sourceUrl: String,
    val favicon: String,
    val folderIds: List<String>,
    val createdAt: Long,
    val updatedAt: Long,
    val deletedAt: Long?,
    val json: JsonObject,
) {
    val isDeleted: Boolean get() = deletedAt.truthy()

    /** The fields this app knows, as the extension stores them. */
    fun known(): Map<String, JsonElement> = mapOf(
        "id" to JsonPrimitive(id),
        "kind" to JsonPrimitive(kind),
        "text" to JsonPrimitive(text),
        "title" to JsonPrimitive(title),
        "host" to JsonPrimitive(host),
        "sourceUrl" to JsonPrimitive(sourceUrl),
        "favicon" to JsonPrimitive(favicon),
        "folderIds" to JsonArray(folderIds.map { JsonPrimitive(it) }),
        "createdAt" to JsonPrimitive(createdAt),
        "updatedAt" to JsonPrimitive(updatedAt),
        "deletedAt" to (deletedAt?.let { JsonPrimitive(it) } ?: JsonNull),
    )

    fun toJson(): JsonObject = JsonObject(json + known())

    companion object {
        /** Lenient, as the extension reads its own data: `null` only when there is no id. */
        fun read(json: JsonObject): PocketItem? {
            val id = json.text("id") ?: return null
            return PocketItem(
                id = id,
                kind = json.text("kind").orEmpty(),
                text = json.text("text").orEmpty(),
                title = json.text("title").orEmpty(),
                host = json.text("host").orEmpty(),
                sourceUrl = json.text("sourceUrl").orEmpty(),
                favicon = json.text("favicon").orEmpty(),
                folderIds = (json["folderIds"] as? JsonArray).orEmpty().mapNotNull { it.stringOrNull() },
                createdAt = json.long("createdAt") ?: 0L,
                updatedAt = json.long("updatedAt") ?: 0L,
                deletedAt = json.long("deletedAt"),
                json = json,
            )
        }
    }
}

/** One folder (`pf`). [json] keeps the fields this app does not know. */
data class PocketFolder(
    val id: String,
    val name: String,
    val color: String,
    val order: Long,
    val createdAt: Long,
    val updatedAt: Long,
    val deletedAt: Long?,
    val json: JsonObject,
) {
    val isDeleted: Boolean get() = deletedAt.truthy()

    fun known(): Map<String, JsonElement> = mapOf(
        "id" to JsonPrimitive(id),
        "name" to JsonPrimitive(name),
        "color" to JsonPrimitive(color),
        "order" to JsonPrimitive(order),
        "createdAt" to JsonPrimitive(createdAt),
        "updatedAt" to JsonPrimitive(updatedAt),
        "deletedAt" to (deletedAt?.let { JsonPrimitive(it) } ?: JsonNull),
    )

    fun toJson(): JsonObject = JsonObject(json + known())

    companion object {
        fun read(json: JsonObject): PocketFolder? {
            val id = json.text("id") ?: return null
            return PocketFolder(
                id = id,
                name = json.text("name").orEmpty(),
                color = json.text("color").orEmpty(),
                order = json.long("order") ?: 0L,
                createdAt = json.long("createdAt") ?: 0L,
                updatedAt = json.long("updatedAt") ?: 0L,
                deletedAt = json.long("deletedAt"),
                json = json,
            )
        }
    }
}

/** Items and folders together, as the extension's merge and import see them. */
data class PocketSnapshot(val items: List<PocketItem>, val folders: List<PocketFolder>) {
    companion object {
        val EMPTY = PocketSnapshot(emptyList(), emptyList())
    }
}

internal fun JsonObject.long(field: String): Long? =
    (this[field] as? JsonPrimitive)?.takeIf { !it.isString && it !is JsonNull }?.longOrNull

internal fun JsonElement.stringOrNull(): String? =
    (this as? JsonPrimitive)?.takeIf { it.isString }?.content
