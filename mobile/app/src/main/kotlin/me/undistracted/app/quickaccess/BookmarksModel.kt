package me.undistracted.app.quickaccess

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.data.store.Workspace
import me.undistracted.model.bookmark.Bookmark

/** What was just removed and can be put back. [number] tells one removal from the next. */
data class RemovedBookmark(val item: Bookmark, val number: Int)

data class BookmarksState(
    val loading: Boolean = true,
    val all: List<Bookmark> = emptyList(),
    val removed: RemovedBookmark? = null,
    val failed: Boolean = false,
)

sealed interface BookmarksAct {
    data object Back : BookmarksAct
    data object Add : BookmarksAct
    data class Open(val url: String) : BookmarksAct
    data class Edit(val url: String) : BookmarksAct
    data class Delete(val url: String) : BookmarksAct
    data object Undo : BookmarksAct
    data object UndoGone : BookmarksAct
}

private data class Ui(val removed: RemovedBookmark? = null, val failed: Boolean = false, val count: Int = 0)

/** The bookmarks of one profile, [workspace]. */
class BookmarksModel(val workspace: Workspace) : ViewModel() {

    private val ui = MutableStateFlow(Ui())
    private val repo by lazy { workspace.bookmarks }

    val state: StateFlow<BookmarksState> = combine(repo.all, ui) { all, ui ->
        BookmarksState(loading = false, all = all, removed = ui.removed, failed = ui.failed)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, BookmarksState())

    fun act(act: BookmarksAct) {
        when (act) {
            is BookmarksAct.Delete -> run {
                val gone = repo.remove(act.url) ?: return@run
                ui.update { it.copy(removed = RemovedBookmark(gone, it.count + 1), count = it.count + 1) }
            }
            BookmarksAct.Undo -> {
                val removed = ui.value.removed ?: return
                ui.update { it.copy(removed = null) }
                run { repo.restore(removed.item) }
            }
            BookmarksAct.UndoGone -> ui.update { it.copy(removed = null) }
            // The page does these.
            BookmarksAct.Back, BookmarksAct.Add, is BookmarksAct.Open, is BookmarksAct.Edit -> Unit
        }
    }

    /** A failure is words on the page, never a closed app. */
    private fun run(block: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                ui.update { it.copy(failed = false) }
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                ui.update { it.copy(failed = true) }
            }
        }
    }
}
