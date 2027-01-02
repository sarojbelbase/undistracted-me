package me.undistracted.model.occasions

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.model.countdown.text

// Port of parseContacts of app/utilities/googleContacts.js.

private fun JsonObject.list(field: String) = (this[field] as? JsonArray).orEmpty().filterIsInstance<JsonObject>()

/** The days of the People API's `connections`, in the shape the extension keeps them. */
fun parseContacts(connections: List<JsonObject>): List<JsonObject> {
    val days = mutableListOf<JsonObject>()
    val seen = HashSet<String>()
    for (person in connections) {
        val name = person.list("names").firstOrNull()?.text("displayName")?.takeIf { it.isNotEmpty() } ?: continue
        val resource = person.text("resourceName") ?: "unknown_$name"
        val photo = person.list("photos").firstOrNull()?.text("url")
        fun add(entry: JsonObject, kind: String, i: Int, type: String) {
            val date = entry["date"] as? JsonObject ?: return
            val month = date.text("month")?.toIntOrNull()?.takeIf { it in 1..12 } ?: return
            val day = date.text("day")?.toIntOrNull()?.takeIf { it in 1..31 } ?: return
            if (!seen.add("$name|$type|$month|$day")) return
            days += JsonObject(
                buildMap {
                    put("id", JsonPrimitive("${resource}_${kind}_$i"))
                    put("name", JsonPrimitive(name))
                    put("type", JsonPrimitive(type))
                    put("month", JsonPrimitive(month))
                    put("day", JsonPrimitive(day))
                    if (photo != null) put("photoUrl", JsonPrimitive(photo))
                },
            )
        }
        person.list("birthdays").forEachIndexed { i, b -> add(b, "birthday", i, "birthday") }
        person.list("events").forEachIndexed { i, e ->
            add(e, "event", i, if (e.text("type")?.lowercase() == "anniversary") "anniversary" else "other")
        }
    }
    return days
}
