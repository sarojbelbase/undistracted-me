package me.undistracted.model.events

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * An event as stored: one of `widget_events` or a Google one. Dates are `YYYY-MM-DD`, times `HH:MM`
 * and empty when there is none. [json] is the stored object, with all the fields not named here.
 */
data class Event(
    val id: String,
    val title: String = "",
    val startDate: String = "",
    val startTime: String = "",
    val endDate: String = "",
    val endTime: String = "",
    val json: JsonObject = JsonObject(emptyMap()),
) {
    val isGoogle: Boolean get() = json.text("_source") == "gcal"
    val answer: String get() = json.text("answer")

    companion object {
        fun of(json: JsonObject) = Event(
            id = json.text("id"),
            title = json.text("title"),
            startDate = json.text("startDate"),
            startTime = json.text("startTime"),
            endDate = json.text("endDate"),
            endTime = json.text("endTime"),
            json = json,
        )
    }
}

/** The text of a plain value, or "" when there is none. */
internal fun JsonObject.text(key: String): String =
    (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content.orEmpty()
