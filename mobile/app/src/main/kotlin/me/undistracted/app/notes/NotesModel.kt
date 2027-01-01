package me.undistracted.app.notes

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import me.undistracted.data.notes.NoteRepo
import me.undistracted.data.notes.notes
import me.undistracted.data.store.Workspace
import me.undistracted.model.notes.Inline
import me.undistracted.model.notes.LineKind
import me.undistracted.model.notes.Note
import me.undistracted.model.notes.NoteLine
import me.undistracted.model.notes.noteLines
import me.undistracted.model.notes.renderInline
import me.undistracted.sync.Paths

/** The id the extension gives its first notes widget. */
internal const val FIRST_LIST = "notes"

private class Removed(val notes: NoteRepo, val note: Note, val cleared: Boolean)

/** The note that was just deleted, until Undo or its time is over. One for each workspace. */
internal class NoteTrash {
    private var last: Removed? = null
    private val count = MutableStateFlow(0)

    /** Above 0 while something can be brought back. Each delete has its own number. */
    val waiting = MutableStateFlow(0)

    suspend fun take(notes: NoteRepo, id: String) {
        val all = notes.now()
        val note = all.firstOrNull { it.id == id } ?: return
        if (note.text.isEmpty()) {
            // A note that was emptied first goes with nothing to bring back. The last one stays.
            if (all.size > 1) notes.remove(id)
            return
        }
        // The last one is emptied, not removed, as the extension does.
        val cleared = all.size <= 1
        if (cleared) notes.save(id, "", notes.registerNow(id)) else notes.remove(id)
        last = Removed(notes, note, cleared)
        count.value++
        waiting.value = count.value
    }

    suspend fun undo() {
        val removed = last ?: return
        forget()
        val notes = removed.notes
        if (removed.cleared) {
            notes.save(removed.note.id, removed.note.text, notes.registerNow(removed.note.id))
        } else {
            notes.restore(removed.note)
        }
    }

    fun forget() {
        last = null
        waiting.value = 0
    }
}

internal val Workspace.trash: NoteTrash get() = repo(NoteTrash::class) { NoteTrash() }

/** A row of the list. [detail] is the start of the text under the title. */
internal data class NoteRow(val list: String, val id: String, val title: String, val detail: String, val text: String)

internal data class NotesState(
    val profile: String = "",
    /** Null while loading. The rows of each list that has some, the first list first. */
    val lists: List<List<NoteRow>>? = null,
    val query: String = "",
    /** Above 0 while a delete can be undone. */
    val undo: Int = 0,
) {
    val found: List<List<NoteRow>>
        get() = lists.orEmpty().map { rows -> rows.filter { it.text.contains(query.trim(), ignoreCase = true) } }
            .filter { it.isNotEmpty() }
}

internal sealed interface NotesAct {
    data class Search(val query: String) : NotesAct
    data class Open(val list: String, val id: String) : NotesAct
    data object New : NotesAct
    data class Delete(val list: String, val id: String) : NotesAct
    data object Undo : NotesAct
    data object UndoGone : NotesAct
}

private fun words(parts: List<Inline>): String = parts.joinToString("") {
    when (it) {
        is Inline.Words -> it.text
        is Inline.Web -> it.text
        is Inline.Code -> it.text
        is Inline.Link -> words(it.children)
        is Inline.Styled -> words(it.children)
        Inline.Break -> " "
    }
}

private fun shown(line: NoteLine): String = when (line.kind) {
    LineKind.Fence, LineKind.Rule -> ""
    LineKind.Code -> line.text
    else -> words(renderInline(line.text))
}.trim()

/** The title and the start of the body as a person reads them, without the signs. */
internal fun rowOf(list: String, note: Note, untitled: String): NoteRow {
    val lines = noteLines(note.text.take(600))
    val first = shown(lines.first())
    val rest = lines.drop(1).asSequence().map(::shown).filter { it.isNotEmpty() }.take(3).joinToString(" · ")
    // With no title the text is the label, as in the extension.
    val title = first.ifEmpty { rest.take(200).ifEmpty { untitled } }
    return NoteRow(list, note.id, title, if (first.isEmpty()) "" else rest, note.text)
}

/** Every list of notes with its notes. Blank notes are left out: there is nothing to read. */
@OptIn(ExperimentalCoroutinesApi::class)
internal fun noteLists(ws: Workspace, untitled: String): Flow<List<List<NoteRow>>> = ws.regs.table("n/")
    .map { regs ->
        regs.keys.map { Paths.decode(it.split('/')[1]) }.distinct().sortedWith(compareBy({ it != FIRST_LIST }, { it }))
    }
    .distinctUntilChanged()
    .flatMapLatest { ids ->
        if (ids.isEmpty()) {
            flowOf(emptyList())
        } else {
            combine(ids.map { id -> ws.notes(id).all.map { all -> all.filter { it.text.isNotBlank() }.map { rowOf(id, it, untitled) } } }) { lists ->
                lists.filter { it.isNotEmpty() }
            }
        }
    }

internal class NotesModel(workspaces: suspend () -> Flow<Workspace>, untitled: String) : ViewModel() {
    private val query = MutableStateFlow("")
    private var current: Workspace? = null

    @OptIn(ExperimentalCoroutinesApi::class)
    val state: StateFlow<NotesState> = flow { emitAll(workspaces()) }
        .flatMapLatest { ws ->
            current = ws
            combine(noteLists(ws, untitled), query, ws.trash.waiting) { lists, q, undo -> NotesState(ws.profileId, lists, q, undo) }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), NotesState())

    /** What does not move to another screen. */
    fun act(act: NotesAct) {
        val ws = current ?: return
        when (act) {
            is NotesAct.Search -> query.value = act.query
            is NotesAct.Delete -> viewModelScope.launch { ws.trash.take(ws.notes(act.list), act.id) }
            NotesAct.Undo -> viewModelScope.launch { ws.trash.undo() }
            NotesAct.UndoGone -> ws.trash.forget()
            is NotesAct.Open, NotesAct.New -> Unit
        }
    }
}
