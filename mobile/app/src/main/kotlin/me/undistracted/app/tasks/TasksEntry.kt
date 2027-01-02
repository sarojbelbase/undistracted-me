package me.undistracted.app.tasks

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.InProfile
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.app.graph
import me.undistracted.app.settings.accounts.AccountsKey
import me.undistracted.data.store.Workspace
import me.undistracted.data.tasks.tasks
import me.undistracted.design.UmIcons
import me.undistracted.model.tasks.searchTasks

@Serializable
data class TasksKey(val profile: String? = null) : NavKey

object TasksEntry : FeatureEntry {
    override val id = "tasks"
    override val title = R.string.tasks_title
    override val icon = UmIcons.CheckCircleFill
    override val place = Place.Records
    override val start: NavKey = TasksKey()

    // One list of tasks for a profile: a widget's instance does not pick records.
    override fun startAt(profile: String?, instance: String?): NavKey = TasksKey(profile)

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> = ws.tasks.all.map { all ->
        if (text.isBlank()) emptyList() else searchTasks(all, text).map { SearchHit(id, it.id, it.title, it.due) }
    }

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<TasksKey> { key ->
            val context = LocalContext.current
            InProfile(key.profile, R.string.tasks_title, nav::back) { open, _ ->
                val parts = remember(open) { TaskParts.of(context, open) }
                TasksRoute(parts, nav::back) { nav.open(AccountsKey) }
            }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) {
        val context = LocalContext.current
        val parts = remember(ws) { TaskParts.of(context, ws) }
        TaskDialog(parts, itemId, close)
    }
}

private const val CLOSED = "closed"
private const val ADD = ""

@Composable
internal fun TasksRoute(parts: TaskParts, back: () -> Unit, signIn: () -> Unit) {
    val model = viewModel(key = "tasks-${parts.profileId}") { TasksModel(parts) }
    val state by model.state.collectAsStateWithLifecycle()
    // Which dialog is up: none, the new one or the id of a task.
    var dialog by rememberSaveable { mutableStateOf(CLOSED) }

    LifecycleResumeEffect(model) {
        model.act(TasksAct.Resume)
        onPauseOrDispose {}
    }
    val screen = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        model.act(TasksAct.ScreenAnswer(it.data))
    }
    LaunchedEffect(state.screen) {
        state.screen?.let {
            model.act(TasksAct.ScreenStarted)
            runCatching { screen.launch(IntentSenderRequest.Builder(it).build()) }
        }
    }
    LaunchedEffect(state.signIn) {
        if (state.signIn) {
            model.act(TasksAct.SignInOpened)
            signIn()
        }
    }

    TasksScreen(
        state,
        { act ->
            when (act) {
                TasksAct.Add -> dialog = ADD
                is TasksAct.Edit -> dialog = act.id
                else -> model.act(act)
            }
        },
        back,
    )
    if (dialog != CLOSED) {
        TaskDialog(parts, dialog.takeIf { it != ADD }, { dialog = CLOSED }, state.list)
    }
}
