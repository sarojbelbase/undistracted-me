package me.undistracted.model.notes

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.sync.jsTrim

// app/utilities/noteText.js

data class SplitNote(val titleLine: String, val bodyText: String)

/** The title is the first line, the body is the rest. */
fun splitNote(text: String?): SplitNote {
    val t = text.orEmpty()
    val nl = t.indexOf('\n')
    return if (nl < 0) SplitNote(t, "") else SplitNote(t.substring(0, nl), t.substring(nl + 1))
}

fun mergeNote(title: String, body: String?): String = if (body.isNullOrEmpty()) title else "$title\n$body"

private val FENCE = Regex("^$SP*`{3,}")
private val LINE_SIGN =
    Regex("^$SP*(?:#{1,6}$SP+|>$SP?|(?:[-*+]|[0-9]+\\.)$SP+(?:\\[[ xX]\\]$SP+)?|\\[[ xX]\\]$SP+)")
private val LINK_ADDRESS = Regex("\\]\\((?:(?!\\))$NOT_SP)*+\\)")
private val SPACE_RUN = Regex("$SP+")
private val LETTER_OR_NUMBER = Regex("[\\p{L}\\p{N}]")

/** Signs like # or - [ ] and the address behind a link are not words. */
fun countWords(body: String?): Int = body.orEmpty()
    .split("\n")
    .joinToString("\n") { if (FENCE.containsMatchIn(it)) "" else LINE_SIGN.replaceFirst(it, "") }
    .replace(LINK_ADDRESS, "]")
    .split(SPACE_RUN)
    .count(LETTER_OR_NUMBER::containsMatchIn)

/** The title, else the first 80 characters of the body, else "Untitled note". */
fun noteLabel(text: String?): String {
    val (titleLine, bodyText) = splitNote(text)
    val title = jsTrim(titleLine)
    if (title.isNotEmpty()) return title
    val body = jsTrim(bodyText)
    return if (body.isEmpty()) "Untitled note" else body.replace(SPACE_RUN, " ").take(80)
}

/** Old shapes of a widget's notes (plain strings, notes without an id) as note objects. */
fun migrateNotes(notes: JsonElement?, now: Long, newId: () -> String): List<Note> {
    if (notes !is JsonArray) return emptyList()
    return notes.map { n ->
        val text = ((n as? JsonObject)?.get("text") as? JsonPrimitive)?.takeIf { it.isString }?.content
        when {
            n is JsonPrimitive && n.isString -> Note(newId(), n.content, now)
            text != null -> {
                val id = ((n as JsonObject)["id"] as? JsonPrimitive)?.takeIf { it.isString }?.content
                val at = (n["updatedAt"] as? JsonPrimitive)?.takeIf { !it.isString }?.content?.toDoubleOrNull()
                Note(id?.takeIf { it.isNotEmpty() } ?: newId(), text, at?.toLong() ?: now)
            }
            else -> Note(newId(), "", now)
        }
    }
}
