package me.undistracted.data.notes

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.notes.Note
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Reg
import me.undistracted.sync.jsTrim

/** What a [NoteRepo.save] did. */
sealed interface SaveResult {
    /**
     * What the editor now builds on: hand it to the next save. Its text is what the editor
     * should show when nothing was typed since.
     */
    val base: Reg?

    data class Saved(override val base: Reg?) : SaveResult

    /** The note changed meanwhile, so the other text is kept in the note [id]. */
    data class CopyMade(val id: String, override val base: Reg?) : SaveResult
}

/** The notes of one widget (`n/<widget>`), the oldest first as the extension shows them. */
class NoteRepo(private val ws: Workspace, val widgetId: String) {
    private val at = Paths.of("n", widgetId)
    private val list = ListRepo(ws, at, NoteCodec, newestFirst = false)

    /** One change at a time, so two saves do not build on the same register. */
    private val changing = Mutex()

    val all: Flow<List<Note>> = list.all

    suspend fun now(): List<Note> = list.now()

    /**
     * The register of a note, which an editor remembers as the one it started from. `null`
     * for a note that was never saved. A removed note still has one.
     */
    fun register(id: String): Flow<Reg?> = ws.regs.table("$at/").map { it[path(id)] }.distinctUntilChanged()

    suspend fun registerNow(id: String): Reg? = ws.regs.tableNow("$at/")[path(id)]

    /**
     * Saves the [text] an editor holds that started from [base], `null` for a new note. Text
     * that is the same as that of [base] writes nothing, and neither does a blank new note.
     * When both the editor and somebody else changed the note, both texts are kept.
     */
    suspend fun save(id: String, text: String, base: Reg?): SaveResult = changing.withLock {
        val path = path(id)
        val started = textOf(base)
        if (base != null && text == started) return@withLock SaveResult.Saved(base)
        if (base == null && jsTrim(text).isEmpty()) return@withLock SaveResult.Saved(null)

        val before = ws.regs.tableNow("$at/")
        val current = before[path]
        // A note removed elsewhere and emptied here stays removed.
        if (current != null && !Merge.isLive(path, current) && jsTrim(text).isEmpty()) {
            return@withLock SaveResult.Saved(base)
        }
        val shown = Merge.orderedIds(before, at, false).map(Paths::decode)

        ws.edits.edit {
            val old = get(path) as? JsonObject
            // An item the stored order does not name is placed by its stamp, so a new stamp
            // would move it. Then the order shown is stored with it, as the extension does.
            val order = (get("$at/${Merge.ORDER}") as? JsonArray).orEmpty()
            val unplaced = old != null && JsonPrimitive(Paths.encode(id)) !in order
            val note = Note(id, text, now)
            val value = note.write(old ?: base?.value as? JsonObject)
            // `updatedAt` only changes with the text.
            if (old == null || Note.read(old)?.text != text) putNote(path, value, base)
            if (unplaced) arrange(at, shown)
        }

        val after = ws.regs.tableNow("$at/")
        val stored = after[path]
        // When somebody wrote right after this save, the editor keeps building on the old
        // register, so its next save keeps both.
        val next = if (textOf(stored) == text) stored else base
        val copy = (after.keys - before.keys).firstOrNull { it.startsWith("$path-c") }
        if (copy == null) {
            SaveResult.Saved(next)
        } else {
            SaveResult.CopyMade(Paths.decode(copy.substringAfterLast('/')), next)
        }
    }

    /** The note that was there, for [restore]. */
    suspend fun remove(id: String): Note? = changing.withLock { list.remove(id) }

    /** Undo a [remove]: back in its place. */
    suspend fun restore(note: Note) = changing.withLock { list.restore(note) }

    private fun path(id: String): String {
        require(id.isNotEmpty()) { "a note needs an id" }
        return "$at/${Paths.encode(id)}"
    }

    private fun textOf(reg: Reg?): String = (reg?.value as? JsonObject)?.let(Note::read)?.text.orEmpty()
}

private object NoteCodec : ItemCodec<Note> {
    override fun read(json: JsonObject): Note? = Note.read(json)

    override fun write(item: Note, old: JsonObject?): JsonObject = item.write(old ?: item.json)

    override fun id(item: Note): String = item.id
}

private class NoteRepos(private val ws: Workspace) {
    private val repos = ConcurrentHashMap<String, NoteRepo>()

    fun of(widgetId: String): NoteRepo = repos.getOrPut(widgetId) { NoteRepo(ws, widgetId) }
}

/** The notes of a widget in this workspace, one repo for each. */
fun Workspace.notes(widgetId: String): NoteRepo = repo(NoteRepos::class) { NoteRepos(it) }.of(widgetId)
