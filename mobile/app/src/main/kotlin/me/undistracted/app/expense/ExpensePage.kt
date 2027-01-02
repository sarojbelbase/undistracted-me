package me.undistracted.app.expense

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.io.ByteArrayOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import me.undistracted.app.R

/** A file this large is not a list of expenses. */
private const val MAX_FILE = 5 * 1024 * 1024

/** The screen with its dialogs and the file pickers of the system. */
@Composable
internal fun ExpensePage(model: ExpenseModel, back: () -> Unit) {
    val context = LocalContext.current.applicationContext
    val scope = rememberCoroutineScope()
    val state by model.state.collectAsStateWithLifecycle()
    // "" adds, an id edits.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var settings by rememberSaveable { mutableStateOf(false) }

    // The day may have changed while the app was away.
    LifecycleResumeEffect(Unit) {
        model.act(ExpenseAct.Refresh)
        onPauseOrDispose {}
    }

    val import = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                val text = read(context, uri)
                model.act(if (text == null) ExpenseAct.Failed(R.string.expense_error_read) else ExpenseAct.Read(text))
            }
        }
    }
    fun save(uri: Uri?, text: suspend () -> String) {
        if (uri == null) return
        scope.launch {
            if (!write(context, uri, text())) model.act(ExpenseAct.Failed(R.string.expense_error_write))
        }
    }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { save(it, model::csv) }
    val example = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { save(it, model::example) }

    val act: (ExpenseAct) -> Unit = { act ->
        when (act) {
            ExpenseAct.Back -> back()
            ExpenseAct.Add -> editing = ""
            is ExpenseAct.Edit -> editing = act.id
            ExpenseAct.OpenSettings -> {
                model.act(act)
                settings = true
            }
            ExpenseAct.Import -> import.launch(arrayOf("text/*", "application/csv", "application/vnd.ms-excel"))
            ExpenseAct.Export -> export.launch("expenses_${state.today}.csv")
            ExpenseAct.Example -> example.launch("expenses-example.csv")
            else -> model.act(act)
        }
    }

    // The question about replacing is not asked under the settings.
    LaunchedEffect(state.replace != null) { if (state.replace != null) settings = false }

    ExpenseScreen(state, act)
    editing?.let { id ->
        if (!state.loading) ExpenseDialog(model.workspace, state.list, id.ifEmpty { null }) { editing = null }
    }
    if (settings && !state.loading) ExpenseSettingsDialog(state, act, { settings = false })
    state.replace?.let { ExpenseReplaceDialog(state.all.size, it.size, act) }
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
