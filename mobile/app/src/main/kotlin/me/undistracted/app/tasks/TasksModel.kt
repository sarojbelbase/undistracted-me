package me.undistracted.app.tasks

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.ZoneId
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import me.undistracted.app.graph
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.google.GoogleFeature
import me.undistracted.data.google.GoogleScopes
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.Online
import me.undistracted.data.net.SystemOnline
import me.undistracted.data.store.Workspace
import me.undistracted.data.tasks.GoogleTasks
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.tasks.TasksRepo
import me.undistracted.data.tasks.tasks
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.model.tasks.isLocalTask

/** The Google list as the screens use it. See [GoogleTasks]. */
internal interface GoogleList {
    val state: Flow<Loadable<List<Task>>>
    suspend fun refresh(force: Boolean): Problem?
    suspend fun add(title: String, notes: String?, due: String?): Problem?
    suspend fun toggle(id: String): Problem?
    suspend fun update(id: String, patch: TaskPatch): Problem?
    suspend fun remove(id: String): Problem?
}

private fun GoogleTasks.asList() = object : GoogleList {
    override val state = this@asList.state
    override suspend fun refresh(force: Boolean) = this@asList.refresh(force)
    override suspend fun add(title: String, notes: String?, due: String?) = this@asList.add(title, notes, due)
    override suspend fun toggle(id: String) = this@asList.toggle(id)
    override suspend fun update(id: String, patch: TaskPatch) = this@asList.update(id, patch)
    override suspend fun remove(id: String) = this@asList.remove(id)
}

enum class TaskList { Google, Local }

/** [NoScope]: there is an account, but Google Tasks was not allowed. */
enum class Connection { Yes, NoScope, No }

/** What the screen and the dialog work with. */
internal class TaskParts(
    val profileId: String,
    val repo: TasksRepo,
    val google: GoogleList?,
    val tokens: GoogleTokens,
    val online: Online,
    /** Says when there is internet again. */
    val back: Flow<Unit>,
    val setting: suspend (key: String) -> JsonElement?,
    val now: () -> Long,
    val zone: () -> ZoneId,
    val newId: () -> String,
) {
    suspend fun connection(): Connection {
        if (google == null) return Connection.No
        return when (val state = tokens.token(profileId)) {
            is TokenState.Ok -> if (state.allows(GoogleFeature.Tasks)) Connection.Yes else Connection.NoScope
            is TokenState.NeedsScreen -> Connection.NoScope
            // Asked without internet: there is an account.
            TokenState.Offline -> Connection.Yes
            TokenState.SignedOut, is TokenState.Unavailable -> Connection.No
        }
    }

    companion object {
        fun of(context: Context, ws: Workspace): TaskParts {
            val graph = context.graph
            return TaskParts(
                profileId = ws.profileId,
                repo = ws.tasks,
                google = TasksData.google(ws)?.asList(),
                tokens = graph.tokens,
                online = graph.online,
                back = SystemOnline(context.applicationContext).back(),
                setting = { key -> ws.settings.app(key) { it }.first() },
                now = graph.now,
                zone = ZoneId::systemDefault,
                newId = { UUID.randomUUID().toString() },
            )
        }
    }
}

/** A local task that was deleted and can come back. [n] tells one delete from the next. */
data class Deleted(val task: Task, val n: Int)

data class TasksState(
    /** The local list is not read yet. */
    val loading: Boolean = true,
    val local: List<Task> = emptyList(),
    /** Google's list, null before anything is known about it. */
    val google: Loadable<List<Task>>? = null,
    /** Null until Google was asked who is there. */
    val connection: Connection? = null,
    val picked: TaskList? = null,
    val query: String = "",
    val online: Boolean = true,
    val refreshing: Boolean = false,
    /** For due labels and the age of the list. */
    val now: Long = 0,
    val zone: ZoneId = ZoneId.of("UTC"),
    val deleted: Deleted? = null,
    /** Google did not take a change. */
    val refused: Boolean = false,
    /** A screen of Google that waits to be started. */
    val screen: PendingIntent? = null,
    /** There is no account: the Accounts page has to open. */
    val signIn: Boolean = false,
) {
    val list: TaskList get() = picked ?: if (connection == Connection.Yes) TaskList.Google else TaskList.Local
    val googleTasks: List<Task> get() = google?.value.takeIf { connection == Connection.Yes }.orEmpty()
    val shown: List<Task> get() = if (list == TaskList.Google) googleTasks else local
}

sealed interface TasksAct {
    data class Pick(val list: TaskList) : TasksAct
    data class Query(val text: String) : TasksAct
    data object Add : TasksAct
    data class Edit(val id: String) : TasksAct
    data class Toggle(val task: Task) : TasksAct
    data class Delete(val task: Task) : TasksAct
    data object Undo : TasksAct
    data object UndoGone : TasksAct
    data object RefusedSeen : TasksAct
    data object Resume : TasksAct
    data object Refresh : TasksAct
    data object Connect : TasksAct
    data object ScreenStarted : TasksAct
    data class ScreenAnswer(val data: Intent?) : TasksAct
    data object SignInOpened : TasksAct
}

internal class TasksModel(private val parts: TaskParts) : ViewModel() {
    private val shown = MutableStateFlow(TasksState(now = parts.now(), zone = parts.zone(), online = parts.online.isOnline()))
    val state: StateFlow<TasksState> = shown.asStateFlow()

    private var deletes = 0

    init {
        run { repo.all.collect { local -> shown.update { it.copy(loading = false, local = local) } } }
        parts.google?.let { google -> run { google.state.collect { got -> shown.update { it.copy(google = got) } } } }
        run { back.collect { load(force = false) } }
    }

    /** [force] asks Google even when the list is fresh. */
    private suspend fun load(force: Boolean) {
        shown.update { it.copy(now = parts.now(), zone = parts.zone(), online = parts.online.isOnline()) }
        val connection = parts.connection()
        shown.update { it.copy(connection = connection) }
        val google = parts.google ?: return
        if (connection != Connection.Yes) return
        shown.update { it.copy(refreshing = true) }
        try {
            google.refresh(force)
        } finally {
            shown.update { it.copy(refreshing = false, now = parts.now(), online = parts.online.isOnline()) }
        }
    }

    fun act(act: TasksAct) {
        when (act) {
            is TasksAct.Pick -> shown.update { it.copy(picked = act.list) }
            is TasksAct.Query -> shown.update { it.copy(query = act.text) }
            // The route opens the dialog.
            TasksAct.Add, is TasksAct.Edit -> Unit
            is TasksAct.Toggle -> run {
                if (isLocalTask(act.task)) repo.toggle(act.task.id, now()) else took(google?.toggle(act.task.id))
            }
            is TasksAct.Delete -> run {
                if (isLocalTask(act.task)) {
                    val gone = repo.remove(act.task.id) ?: return@run
                    shown.update { it.copy(deleted = Deleted(gone, ++deletes)) }
                } else {
                    took(google?.remove(act.task.id))
                }
            }
            TasksAct.Undo -> {
                val back = shown.value.deleted?.task ?: return
                shown.update { it.copy(deleted = null) }
                run { repo.restore(back) }
            }
            TasksAct.UndoGone -> shown.update { it.copy(deleted = null) }
            TasksAct.RefusedSeen -> shown.update { it.copy(refused = false) }
            TasksAct.Resume -> run { load(force = false) }
            TasksAct.Refresh -> run { load(force = true) }
            TasksAct.Connect -> run {
                if (tokens.token(profileId) == TokenState.SignedOut) {
                    shown.update { it.copy(signIn = true) }
                } else {
                    when (val got = tokens.ask(profileId, GoogleScopes.TASKS)) {
                        is TokenState.NeedsScreen -> shown.update { it.copy(screen = got.intent) }
                        else -> load(force = true)
                    }
                }
            }
            TasksAct.ScreenStarted -> shown.update { it.copy(screen = null) }
            is TasksAct.ScreenAnswer -> run {
                tokens.fromScreen(act.data)
                load(force = true)
            }
            TasksAct.SignInOpened -> shown.update { it.copy(signIn = false) }
        }
    }

    private fun took(problem: Problem?) {
        if (problem != null) shown.update { it.copy(refused = true) }
    }

    /** Whatever goes wrong is words on the screen, never a closed app. Nothing is logged. */
    private fun run(block: suspend TaskParts.() -> Unit) {
        viewModelScope.launch {
            try {
                parts.block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                shown.update { it.copy(refused = true, refreshing = false) }
            }
        }
    }
}
