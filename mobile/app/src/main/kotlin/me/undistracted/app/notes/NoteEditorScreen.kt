package me.undistracted.app.notes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmTone
import me.undistracted.model.notes.countWords
import me.undistracted.model.notes.splitNote

internal sealed interface EditorAct {
    data object Back : EditorAct
    data object Delete : EditorAct
}

/** "12 words" of the text under the title, nothing for none. */
@Composable
internal fun wordCount(text: TextFieldState): String {
    val count = countWords(splitNote(text.text.toString()).bodyText)
    return if (count == 0) "" else pluralStringResource(R.plurals.notes_words, count, count)
}

@Composable
internal fun UndoRedo(text: TextFieldState, history: NoteHistory, state: EditorState) {
    UmIconButton(UmIcons.ArrowCounterclockwise, stringResource(R.string.notes_undo), { text.undo(history) }, enabled = state.canUndo)
    UmIconButton(UmIcons.ArrowClockwise, stringResource(R.string.notes_redo), { text.redo(history) }, enabled = state.canRedo)
}

/** The keyboard's height, less what is already below this part of the screen. */
@Composable
private fun Modifier.aboveKeyboard(): Modifier {
    var below by remember { mutableIntStateOf(0) }
    val root = LocalView.current
    val density = LocalDensity.current
    val keyboard = WindowInsets.ime.getBottom(density)
    return onGloballyPositioned { below = (root.height - (it.localToWindow(Offset.Zero).y + it.size.height)).toInt().coerceAtLeast(0) }
        .padding(bottom = with(density) { (keyboard - below).coerceAtLeast(0).toDp() })
}

/** One note on the whole screen. It saves by itself. */
@Composable
internal fun NoteEditorScreen(text: TextFieldState, history: NoteHistory, state: EditorState, act: (EditorAct) -> Unit) {
    Box(Modifier.fillMaxSize().aboveKeyboard(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = PAGE_WIDTH + 64.dp).fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                UmIconButton(UmIcons.ArrowLeft, stringResource(R.string.notes_back), { act(EditorAct.Back) })
                Spacer(Modifier.weight(1f))
                UndoRedo(text, history, state)
                UmIconButton(UmIcons.Trash3Fill, stringResource(R.string.notes_delete), { act(EditorAct.Delete) }, enabled = state.ready)
            }
            NoteField(text, history, state.ready, Modifier.weight(1f).fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp))
            if (state.copied) {
                UmNotice(stringResource(R.string.notes_copied), Modifier.padding(horizontal = 16.dp), UmTone.Warn)
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 4.dp), Arrangement.End) {
                BasicText(wordCount(text), style = UmTheme.type.rowMeta)
            }
            UmDivider(seed = "notes tools")
            NoteTools(text, history, state.ready, Modifier.padding(horizontal = 12.dp))
        }
    }
}
