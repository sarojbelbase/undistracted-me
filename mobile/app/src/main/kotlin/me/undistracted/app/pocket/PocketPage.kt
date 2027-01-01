package me.undistracted.app.pocket

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import java.io.ByteArrayOutputStream
import java.time.ZoneId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.Workspace

/** A file this large is no Pocket export. */
private const val MAX_FILE = 20 * 1024 * 1024

/** The screen with its dialogs and the file pickers of the system. */
@Composable
internal fun PocketPage(ws: Workspace, back: () -> Unit) {
    val context = LocalContext.current
    val now = remember { context.graph.now }
    val model = viewModel(key = "pocket-${ws.profileId}") { PocketModel(ws.pocket, now, ZoneId::systemDefault) }
    val app = context.applicationContext
    val scope = rememberCoroutineScope()
    val state by model.state.collectAsStateWithLifecycle()
    // null: none. "" is the new one, else the id of the save or folder.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var folder by rememberSaveable { mutableStateOf<String?>(null) }
    var settings by rememberSaveable { mutableStateOf(false) }

    // The day may have changed while the app was away.
    LifecycleResumeEffect(Unit) {
        model.act(PocketAct.Refresh)
        onPauseOrDispose {}
    }

    val import = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                val text = read(app, uri)
                model.act(if (text == null) PocketAct.Say(R.string.pocket_error_read) else PocketAct.Read(text))
            }
        }
    }
    fun save(uri: Uri?, text: suspend () -> String) {
        if (uri == null) return
        scope.launch {
            if (!write(app, uri, text())) model.act(PocketAct.Say(R.string.pocket_error_write))
        }
    }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) {
        save(it, model::export)
    }
    val example = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) {
        save(it) { model.example() }
    }

    val act: (PocketAct) -> Unit = { act ->
        when (act) {
            PocketAct.Back -> back()
            PocketAct.Add -> editing = ""
            is PocketAct.Edit -> editing = act.id
            PocketAct.NewFolder -> folder = ""
            is PocketAct.EditFolder -> folder = act.id
            PocketAct.OpenSettings -> settings = true
            is PocketAct.Copy -> copyText(context, act.text)
            is PocketAct.Open -> openLink(context, act.url)
            PocketAct.Import -> {
                settings = false
                import.launch(arrayOf("application/json", "text/*", "application/octet-stream"))
            }
            PocketAct.Export -> export.launch("pocket.json")
            PocketAct.Example -> example.launch("sample_pocket.json")
            PocketAct.DeleteAll -> {
                // The undo bar is on the page, under the dialog.
                settings = false
                model.act(act)
            }
            else -> model.act(act)
        }
    }

    PocketScreen(state, act)
    editing?.let { id -> PocketDialog(ws, id.ifEmpty { null }) { editing = null } }
    folder?.let { id -> FolderDialog(ws, id.ifEmpty { null }) { folder = null } }
    if (settings && !state.loading) PocketSettingsDialog(state, act) { settings = false }
}

/** Null when the file cannot be read or is far too large. */
private suspend fun read(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
    runCatching {
        context.contentResolver.openInputStream(uri)!!.use { input ->
            val out = ByteArrayOutputStream()
            val part = ByteArray(16 * 1024)
            while (out.size() <= MAX_FILE) {
                val count = input.read(part)
                if (count < 0) break
                out.write(part, 0, count)
            }
            if (out.size() > MAX_FILE) null else out.toString("UTF-8").removePrefix("\uFEFF")
        }
    }.getOrNull()
}

private suspend fun write(context: Context, uri: Uri, text: String): Boolean = withContext(Dispatchers.IO) {
    runCatching {
        context.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray()) }
    }.isSuccess
}
