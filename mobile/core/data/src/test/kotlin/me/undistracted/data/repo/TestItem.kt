package me.undistracted.data.repo

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

data class Item(val id: String, val title: String)

/** As a feature writes one: only its own fields change, a number id stays a number. */
object ItemCodecForTests : ItemCodec<Item> {
    private fun JsonObject.text(field: String) =
        (this[field] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    override fun read(json: JsonObject): Item? = Item(json.text("id") ?: return null, json.text("title").orEmpty())

    override fun write(item: Item, old: JsonObject?): JsonObject {
        val id = old?.get("id") ?: item.id.toLongOrNull()?.let(::JsonPrimitive) ?: JsonPrimitive(item.id)
        return JsonObject(old.orEmpty() + ("id" to id) + ("title" to JsonPrimitive(item.title)))
    }

    override fun id(item: Item) = item.id
}
