package me.undistracted.app.notes

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.app.graph
import me.undistracted.app.quick.LocalWidgetInstance
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons

@Serializable
data object NotesKey : NavKey

/** [id] of a note that is not there yet is a new one. */
@Serializable
data class NoteKey(val profile: String, val list: String, val id: String) : NavKey

object NotesEntry : FeatureEntry {
    override val id = "notes"
    override val title = R.string.notes_title
    override val icon = UmIcons.StickyFill
    override val place = Place.Records
    override val start: NavKey = NotesKey

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> = noteLists(ws, "").map { lists ->
        lists.flatten()
            .filter { text.isNotBlank() && it.text.contains(text.trim(), ignoreCase = true) }
            .map { SearchHit(id, it.id, it.title, it.detail.ifEmpty { null }) }
    }

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<NotesKey> { NotesRoute(nav) }
        entry<NoteKey> { NoteRoute(it, nav) }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = NoteDialog(ws, LocalWidgetInstance.current, itemId, close)
}

private suspend fun workspaces(context: Context): Flow<Workspace> = withContext(Dispatchers.IO) { context.graph.workspace }

@Composable
private fun NotesRoute(nav: Nav) {
    val context = LocalContext.current.applicationContext
    val untitled = stringResource(R.string.notes_untitled)
    val model = viewModel { NotesModel({ workspaces(context) }, untitled) }
    val state by model.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var opening by remember { mutableStateOf(false) }
    NotesScreen(
        state,
        { act ->
            when (act) {
                is NotesAct.Open -> nav.open(NoteKey(state.profile, act.list, act.id))
                NotesAct.New -> if (state.lists != null && !opening) {
                    // A second tap must not open a second note.
                    opening = true
                    scope.launch {
                        val list = newNoteList(withContext(Dispatchers.IO) { context.graph.profiles.workspace(state.profile) })
                        nav.open(NoteKey(state.profile, list, UUID.randomUUID().toString()))
                        opening = false
                    }
                }
                else -> model.act(act)
            }
        },
        nav::back,
    )
}

@Composable
private fun NoteRoute(key: NoteKey, nav: Nav) {
    val context = LocalContext.current.applicationContext
    val model = noteModel(key.id, key.list, key.id) {
        withContext(Dispatchers.IO) { context.graph.profiles.workspace(key.profile) }
    }
    val state by model.state.collectAsStateWithLifecycle()
    LaunchedEffect(state.gone) { if (state.gone) nav.back() }
    NoteEditorScreen(model.text, model.history, state) { act ->
        when (act) {
            EditorAct.Back -> {
                model.flush()
                nav.back()
            }
            EditorAct.Delete -> model.delete(nav::back)
        }
    }
}
