package me.undistracted.app.notes

import android.os.Bundle
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.text.TextRange
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.notes.NoteRepo
import me.undistracted.data.notes.SaveResult
import me.undistracted.data.notes.notes
import me.undistracted.data.store.Workspace
import me.undistracted.model.notes.Note
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Reg
import me.undistracted.widgets.core.Bindings

/** Autosave this long after the last key. */
internal const val SAVE_AFTER_MS = 2_000L

internal data class EditorState(
    /** The note is read. Until then the field takes no text. */
    val ready: Boolean = false,
    /** Somebody else changed the note too, so there are two of them now. */
    val copied: Boolean = false,
    /** Removed somewhere else: the editor has nothing to show. */
    val gone: Boolean = false,
    val canUndo: Boolean = false,
    val canRedo: Boolean = false,
)

private const val KEPT = "note"

/**
 * One open note. The text being typed and the register it started from outlive rotation and
 * the end of the process, so nothing typed is lost and a change of another device is kept.
 *
 * [list] null is the list that has the note [item], and [item] null is a new note.
 */
internal class NoteModel(
    handle: SavedStateHandle,
    private val appScope: CoroutineScope,
    private val workspace: suspend () -> Workspace,
    list: String?,
    item: String?,
    /** Runs the block before every sync round. Returns the way to stop that. */
    beforeRound: suspend (suspend () -> Unit) -> () -> Unit,
    now: () -> Long,
) : ViewModel() {
    private val kept: Bundle? = handle.get<Bundle>(KEPT)
    private val id: String = kept?.getString("id") ?: item ?: UUID.randomUUID().toString()
    private var list: String? = kept?.getString("list") ?: list
    private var base: Reg? = kept?.getString("base")?.let { Reg(Json.parseToJsonElement(it) as JsonArray) }

    val text = TextFieldState(kept?.getString("text").orEmpty(), TextRange(kept?.getInt("cursor") ?: 0))
    val history = NoteHistory(now)

    private val shown = MutableStateFlow(EditorState())
    val state: StateFlow<EditorState> = shown.asStateFlow()

    private var repo: NoteRepo? = null
    private var trash: NoteTrash? = null
    private val changing = Mutex()
    private var stop: () -> Unit = {}
    private var deleting = false
    private var removed = false

    init {
        history.onChange = { shown.update { it.copy(canUndo = history.canUndo, canRedo = history.canRedo) } }
        handle.setSavedStateProvider(KEPT) {
            Bundle().apply {
                putString("id", id)
                putString("list", this@NoteModel.list)
                putString("base", base?.raw?.toString())
                // A note that was not read yet has nothing to keep.
                if (state.value.ready || kept != null) putString("text", text.text.toString())
                putInt("cursor", text.selection.min)
            }
        }
        viewModelScope.launch {
            val ws = workspace()
            val at = this@NoteModel.list ?: listOf(ws, id)
            this@NoteModel.list = at
            val notes = ws.notes(at)
            trash = ws.trash
            val current = notes.registerNow(id)
            val stored = textOf(current)
            if (kept?.containsKey("text") != true) {
                base = current
                show(stored, stored.length)
            } else if (current != null && stored == text.text.toString()) {
                base = current
            }
            repo = notes
            shown.update { it.copy(ready = true) }
            launch { stop = beforeRound { withContext(Dispatchers.Main.immediate) { save() } } }
            launch { notes.register(id).collect { changed() } }
            snapshotFlow { text.text.toString() }.collectLatest {
                delay(SAVE_AFTER_MS)
                // Not a child of the wait: a key must not cut a save in two.
                appScope.launch(Dispatchers.Main.immediate) { save() }.join()
            }
        }
    }

    /** Saves now, also when the screen is on its way out. */
    fun flush() {
        appScope.launch(Dispatchers.Main.immediate) { save() }
    }

    private suspend fun save() = changing.withLock {
        val notes = repo ?: return@withLock
        if (removed) return@withLock
        val typed = text.text.toString()
        val result = notes.save(id, typed, base)
        base = result.base
        if (result is SaveResult.CopyMade) shown.update { it.copy(copied = true) }
        val stored = textOf(base)
        if (base != null && stored != typed && text.text.toString() == typed) replace(stored)
    }

    /** The stored note changed. With nothing unsaved the editor shows it. */
    private suspend fun changed() = changing.withLock {
        val notes = repo ?: return@withLock
        if (removed) return@withLock
        val current = notes.registerNow(id)
        if (current == base) return@withLock
        val typed = text.text.toString()
        val stored = textOf(current)
        if (stored == typed && current != null && isLive(current)) {
            base = current
        } else if (typed == textOf(base)) {
            base = current
            if (current != null && !isLive(current)) shown.update { it.copy(gone = true) } else replace(stored)
        }
    }

    /** Takes the note away. [then] runs when it is done. */
    fun delete(then: () -> Unit) {
        // A second tap must not go back twice.
        if (deleting) return
        deleting = true
        appScope.launch(Dispatchers.Main.immediate) {
            save()
            changing.withLock {
                val notes = repo ?: return@withLock
                removed = true
                trash?.take(notes, id)
            }
            then()
        }
    }

    override fun onCleared() {
        stop()
        flush()
    }

    private fun isLive(reg: Reg) = Merge.isLive("n/${Paths.encode(list.orEmpty())}/${Paths.encode(id)}", reg)

    private fun replace(next: String) {
        history.clear()
        show(next, minOf(text.selection.max, next.length))
    }

    private fun show(next: String, cursor: Int) = text.edit {
        replace(0, length, next)
        selection = TextRange(cursor)
    }
}

internal fun textOf(reg: Reg?): String = (reg?.value as? JsonObject)?.let(Note::read)?.text.orEmpty()

/** Where a new note goes: a list a widget shows, [FIRST_LIST] only when there is none. */
internal suspend fun newNoteList(ws: Workspace): String = Bindings.instances(ws, "notes").firstOrNull() ?: FIRST_LIST

/** The list a note is in, else the one for a new note. */
private suspend fun listOf(ws: Workspace, id: String): String {
    val end = "/${Paths.encode(id)}"
    val path = ws.regs.tableNow("n/").entries.firstOrNull { it.key.endsWith(end) && textOf(it.value).isNotEmpty() }?.key
    return path?.split('/')?.get(1)?.let(Paths::decode) ?: newNoteList(ws)
}
