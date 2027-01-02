package me.undistracted.app.notes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import java.io.File
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.UmTone

/** The model of one open note. It saves when the screen pauses. */
@Composable
internal fun noteModel(key: String, list: String?, item: String?, workspace: suspend () -> Workspace): NoteModel {
    val context = LocalContext.current.applicationContext
    val model = viewModel(key = "note $key") {
        val graph = context.graph
        NoteModel(
            createSavedStateHandle(),
            graph.scope,
            workspace,
            list,
            item,
            { block -> withContext(Dispatchers.IO) { graph.engine }.beforeRound(block) },
            graph.now,
            File(context.noBackupFilesDir, "drafts"),
            { graph.widgetPusher.flush() },
        )
    }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { model.flush() }
    return model
}

/** Add or edit over whatever is there. It saves as you type, so closing loses nothing. */
@Composable
internal fun NoteDialog(ws: Workspace, list: String?, item: String?, close: () -> Unit) {
    // Each new note has a key of its own, and keeps it through rotation.
    val fresh = rememberSaveable { item ?: UUID.randomUUID().toString() }
    val model = noteModel("${ws.profileId} $list $fresh", list, item, { ws })
    val state by model.state.collectAsStateWithLifecycle()
    val done = {
        model.flush()
        close()
    }
    LaunchedEffect(state.gone) { if (state.gone) close() }
    val title = stringResource(if (item == null) R.string.notes_new else R.string.notes_edit)
    val copied = stringResource(R.string.notes_copied)
    val finish = stringResource(me.undistracted.design.R.string.ui_done)
    UmStepDialog(
        title = title,
        steps = listOf(
            UmStep(title) {
                NoteTools(model.text, model.history, state.ready)
                NoteField(
                    model.text, model.history, state.ready,
                    Modifier.fillMaxWidth().heightIn(min = 120.dp),
                    TextFieldLineLimits.MultiLine(minHeightInLines = 5, maxHeightInLines = 8),
                )
                if (state.copied) UmNotice(copied, tone = UmTone.Warn)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                    UndoRedo(model.text, model.history, state)
                    BasicText(wordCount(model.text), Modifier.weight(1f), UmTheme.type.rowMeta)
                    UmButton(finish, done, kind = UmButtonKind.Primary)
                }
            },
        ),
        onClose = done,
        icon = UmIcons.StickyFill,
    )
}
