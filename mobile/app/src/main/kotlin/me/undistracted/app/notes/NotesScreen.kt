package me.undistracted.app.notes

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmLoad
import me.undistracted.design.ui.UmLoadable
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.design.R as DesignR

/** The widest a page of text gets. */
internal val PAGE_WIDTH = 640.dp

@Composable
internal fun NotesScreen(state: NotesState, act: (NotesAct) -> Unit, back: () -> Unit) {
    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = PAGE_WIDTH).fillMaxSize().padding(horizontal = 16.dp, vertical = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), back)
                BasicText(
                    stringResource(R.string.notes_title),
                    Modifier.weight(1f).semantics { heading() },
                    UmTheme.type.heading.copy(fontSize = 22.sp),
                )
                UmButton(stringResource(R.string.notes_new), { act(NotesAct.New) }, kind = UmButtonKind.Primary, icon = UmIcons.PlusLg)
            }
            if (!state.lists.isNullOrEmpty()) {
                UmSearchField(state.query, { act(NotesAct.Search(it)) }, Modifier.padding(top = 8.dp))
            }
            Rows(state, act, Modifier.weight(1f).fillMaxWidth())
        }
        if (state.undo > 0) {
            UmUndoBar(
                stringResource(R.string.notes_deleted),
                { act(NotesAct.Undo) },
                { act(NotesAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = state.undo,
            )
        }
    }
}

@Composable
private fun Rows(state: NotesState, act: (NotesAct) -> Unit, modifier: Modifier) {
    if (state.lists?.isEmpty() == true) {
        Box(modifier, Alignment.Center) {
            UmEmpty(
                stringResource(R.string.notes_empty),
                text = stringResource(R.string.notes_empty_text),
                icon = UmIcons.StickyFill,
            )
        }
        return
    }
    UmLoadable(state.lists?.let { UmLoad(it) }, empty = {}, modifier = modifier) {
        val found = state.found
        if (found.isEmpty()) {
            UmEmpty(stringResource(R.string.notes_none_found))
        } else {
            // The last row can be scrolled above the undo bar.
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(top = 4.dp, bottom = 72.dp)) {
                found.forEachIndexed { index, rows ->
                    // One list needs no name.
                    if (found.size > 1) {
                        item(key = "head ${rows.first().list}") {
                            BasicText(
                                stringResource(R.string.notes_list, index + 1),
                                Modifier.padding(top = 12.dp).semantics { heading() },
                                UmTheme.type.label,
                            )
                        }
                    }
                    items(rows, key = { "${it.list}/${it.id}" }) { Row(it, act) }
                }
            }
        }
    }
}

@Composable
private fun Row(note: NoteRow, act: (NotesAct) -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val delete = stringResource(R.string.notes_delete)
    Box {
        Column(
            Modifier
                .fillMaxWidth()
                .combinedClickable(
                    role = Role.Button,
                    onLongClickLabel = delete,
                    onLongClick = { menu = true },
                    onClick = { act(NotesAct.Open(note.list, note.id)) },
                )
                .semantics {
                    customActions = listOf(CustomAccessibilityAction(delete) { act(NotesAct.Delete(note.list, note.id)); true })
                }
                .heightIn(min = 48.dp)
                .padding(vertical = 10.dp),
            Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
        ) {
            BasicText(note.title, style = UmTheme.type.rowTitle.copy(fontSize = 15.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (note.detail.isNotEmpty()) {
                BasicText(
                    note.detail,
                    style = UmTheme.type.rowMeta.copy(fontSize = 12.sp, color = UmTheme.colors.ink4),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        DropdownMenu(menu, { menu = false }) {
            DropdownMenuItem({ Text(delete, style = UmTheme.type.body) }, {
                menu = false
                act(NotesAct.Delete(note.list, note.id))
            })
        }
    }
    UmDivider(seed = note.id)
}
