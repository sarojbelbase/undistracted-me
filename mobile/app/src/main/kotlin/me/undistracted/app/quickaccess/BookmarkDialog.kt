package me.undistracted.app.quickaccess

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.bookmark.Bookmark
import me.undistracted.model.bookmark.linkFrom
import me.undistracted.model.bookmark.shorthandFromUrl

/** What the dialog starts from. [editing] is null when it adds. */
private class Opened(val editing: Bookmark?)

/** Add a bookmark, or change the one whose address is [itemId]. It saves by itself. */
@Composable
internal fun BookmarkDialog(ws: Workspace, itemId: String?, close: () -> Unit) {
    val opened by produceState<Opened?>(null, ws, itemId) {
        val editing = itemId?.let { wanted -> ws.bookmarks.now().firstOrNull { it.url == wanted } }
        if (itemId != null && editing == null) {
            close()
            return@produceState
        }
        value = Opened(editing)
    }
    opened?.let { Form(ws, it.editing, close) }
}

@Composable
private fun Form(ws: Workspace, editing: Bookmark?, close: () -> Unit) {
    val graph = LocalContext.current.graph
    val scope = rememberCoroutineScope()
    val firstLink = editing?.url.orEmpty()
    val firstName = editing?.title.orEmpty()
    val firstMode = editing?.iconMode ?: "favicon"
    var link by rememberSaveable { mutableStateOf(firstLink) }
    var name by rememberSaveable { mutableStateOf(firstName) }
    var mode by rememberSaveable { mutableStateOf(firstMode) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

    // The link of a bookmark that is there stays as it is until it is typed over.
    val made = if (editing != null && link == firstLink) firstLink else linkFrom(link)
    val suggested = if (made.isEmpty()) "" else shorthandFromUrl(made)

    fun save() {
        if (made.isEmpty() || busy) return
        busy = true
        failed = false
        val title = name.trim().ifEmpty { suggested }
        // Outlives the dialog, so a save is never cut in half.
        val done = graph.scope.async {
            if (editing == null) {
                ws.bookmarks.add(made, title, mode, graph.now())
            } else {
                ws.bookmarks.change(editing.url, made, title, mode)
            }
        }
        scope.launch {
            try {
                done.await()
                close()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                busy = false
                failed = true
            }
        }
    }

    val linkLabel = stringResource(R.string.quickaccess_link)
    val linkPlaceholder = stringResource(R.string.quickaccess_link_placeholder)
    val invalid = stringResource(R.string.quickaccess_link_invalid)
    val nameLabel = stringResource(R.string.quickaccess_name)
    val namePlaceholder = stringResource(R.string.quickaccess_name_placeholder)
    val iconLabel = stringResource(R.string.quickaccess_icon)
    val icons = listOf(
        UmOption("favicon", stringResource(R.string.quickaccess_favicon)),
        UmOption("letter", stringResource(R.string.quickaccess_letter)),
    )
    val title = stringResource(if (editing == null) R.string.quickaccess_add else R.string.quickaccess_edit)

    UmStepDialog(
        title = title,
        icon = UmIcons.BookmarkStarFill,
        submit = if (editing == null) title else stringResource(R.string.quickaccess_save),
        onSubmit = ::save,
        onClose = close,
        busy = busy,
        dirty = link != firstLink || name != firstName || mode != firstMode,
        error = if (failed) stringResource(R.string.quickaccess_failed) else null,
        steps = listOf(
            UmStep(title, valid = made.isNotEmpty()) {
                UmField(
                    link,
                    { link = it },
                    linkLabel,
                    placeholder = linkPlaceholder,
                    error = invalid.takeIf { made.isEmpty() && link.trim().length > 3 },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next),
                )
                UmField(name, { name = it }, nameLabel, placeholder = suggested.ifEmpty { namePlaceholder })
                UmSection(iconLabel) {
                    UmSegmented(icons, mode, { mode = it }, iconLabel)
                }
            },
        ),
    )
}
