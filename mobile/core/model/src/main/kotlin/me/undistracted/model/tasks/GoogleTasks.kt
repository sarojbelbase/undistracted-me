package me.undistracted.model.tasks

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// The parts of app/utilities/googleTasks.js that need no network.

/** A list this recent is good enough. */
const val TASKS_FRESH_MS = 5L * 60 * 1000

/** A task as the Google Tasks API gives it. `null` when it has no id. */
fun normalizeTask(raw: JsonObject, listId: String = "@default"): Task? {
    val id = raw.string("id") ?: return null
    return Task(
        id = id,
        title = raw.string("title").orEmpty(),
        completed = raw.string("status") == "completed",
        due = raw.string("due"),
        notes = raw.string("notes"),
        listId = listId,
    )
}

data class LoadedTasks(val list: List<Task>, val missing: List<String>, val complete: Boolean)

/**
 * The answers of every list put together, as `loadGoogleTasks`. [answers] pairs a list id with its
 * tasks, `null` for a list that did not answer. [listsKnown] is false when the lists did not load.
 */
fun gatherGoogleTasks(listsKnown: Boolean, answers: List<Pair<String, List<Task>?>>): LoadedTasks {
    val missing = answers.filter { it.second == null }.map { it.first }
    val list = answers.flatMap { it.second.orEmpty() }.distinctBy { it.id }
    return LoadedTasks(list, missing, listsKnown && missing.isEmpty())
}

/** The body of a new task. */
fun addBody(title: String, notes: String?, due: String?): JsonObject = JsonObject(
    buildMap {
        put("title", JsonPrimitive(title))
        if (!notes.isNullOrEmpty()) put("notes", JsonPrimitive(notes))
        if (!due.isNullOrEmpty()) put("due", JsonPrimitive(due))
    },
)

/** The body of a change: only what [patch] names. A cleared field is sent as null. */
fun patchBody(patch: TaskPatch): JsonObject = JsonObject(
    buildMap {
        patch.title?.let { put("title", JsonPrimitive(it)) }
        patch.notes?.let { put("notes", if (it.isEmpty()) JsonNull else JsonPrimitive(it)) }
        patch.due?.let { put("due", JsonPrimitive(dueToRfc3339(it))) }
    },
)

private val ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).withZone(ZoneOffset.UTC)

fun completeBody(done: Boolean, now: Long): JsonObject = JsonObject(
    mapOf(
        "status" to JsonPrimitive(if (done) "completed" else "needsAction"),
        "completed" to if (done) JsonPrimitive(ISO.format(Instant.ofEpochMilli(now))) else JsonNull,
    ),
)
