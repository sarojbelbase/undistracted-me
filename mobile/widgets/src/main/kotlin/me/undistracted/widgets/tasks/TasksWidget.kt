package me.undistracted.widgets.tasks

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.Problem
import me.undistracted.data.store.Workspace
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.tasks.tasks
import me.undistracted.design.WidgetTheme
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.dueLabel
import me.undistracted.model.tasks.isLocalTask
import me.undistracted.model.tasks.partitionTasks
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmAction
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPusher
import me.undistracted.widgets.core.WidgetSpec

/** One task. [due] and its [tone] ("today", "overdue" or "later") are for open tasks only. */
@Serializable
data class TaskLine(
    val id: String,
    val title: String,
    val done: Boolean = false,
    val due: String? = null,
    val tone: String? = null,
    val local: Boolean = true,
)

/** [left] counts every open task and [finished] every done one, whatever the rows hold. */
@Serializable
data class TasksFaceData(
    val left: Int,
    val finished: Int = 0,
    val open: List<TaskLine> = emptyList(),
    val done: List<TaskLine> = emptyList(),
    /** Google's tasks are shown as last seen: there is no internet. */
    val offline: Boolean = false,
    /** This phone hides the text, so there are no rows. */
    val hidden: Boolean = false,
)

/** The field of `binding.local`: "local" or "google", both without it. */
internal const val SOURCE = "source"

/** As MAX_DONE_ON_FACE of the extension. */
private const val DONE_ROWS = 10

object TasksWidget : WidgetSpec<TasksFaceData> {
    override val type = "tasks"
    override val panel = TasksPanel
    override val serializer = TasksFaceData.serializer()

    override val hideLabel = R.string.w_tasks_hide

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): TasksFaceData {
        // Without an account nothing of Google is drawn, whatever is still stored.
        val shows = (key.local[SOURCE] as? JsonPrimitive)?.content
        val google = TasksData.google(ws)
            ?.takeIf { shows != "local" && TasksData.signedIn(ws.profileId) }?.state?.first()
        val remote = google?.value.orEmpty()
        // The order of the extension: the local ones, last changed first, then Google's.
        val (open, done) = partitionTasks((if (shows == "google") emptyList() else ws.tasks.now()) + remote)
        fun line(task: Task): TaskLine {
            val due = if (task.completed) null else dueLabel(task.due, now, zone)
            return TaskLine(task.id, task.title, task.completed, due?.text, due?.tone, isLocalTask(task))
        }
        val hidden = key.local["hide"] == JsonPrimitive(true)
        return TasksFaceData(
            left = open.size,
            finished = done.size,
            // A phone that hides text is sent none.
            open = if (hidden) emptyList() else open.take(WIDGET_ROWS).map(::line),
            done = if (hidden) emptyList() else done.take(DONE_ROWS).map(::line),
            hidden = hidden,
            offline = google?.problem == Problem.Offline && remote.isNotEmpty(),
        )
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> =
        merge(ws.tasks.all.map {}, TasksData.google(ws)?.state?.map {} ?: emptyFlow())

    /** Midnight, when "Today" and "Tomorrow" move on. Without a due label nothing changes by itself. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? {
        if (data(ws, key, now, zone).open.none { it.due != null }) return null
        val tomorrow = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1)
        return tomorrow.atStartOfDay(zone).toInstant().toEpochMilli()
    }

    override fun samples(): Map<String, TasksFaceData> {
        var n = 0
        fun task(title: String, due: String? = null, tone: String = "later", done: Boolean = false) =
            TaskLine("task_${n++}", title, done, due, due?.let { tone })
        val open = listOf(
            task("Send the invoice", "Dec 30", "overdue"),
            task("Book flights for the spring visit", "Today", "today"),
            task("Review the billing fix"),
            task("Renew the domain", "Tomorrow"),
            task("तरकारी किन्ने"),
            task("Draft the update email", "Mon"),
            task("Order printer paper"),
            task("Plan next week"),
            task("Water the plants"),
        )
        val done = listOf("Pay the rent", "Call the bank", "Back up the photos", "Fix the gate", "Post the letter", "Buy soap")
            .map { task(it, done = true) }
        return linkedMapOf(
            "full" to TasksFaceData(open.size, 3, open, done.take(3)),
            "empty" to TasksFaceData(0),
            "done" to TasksFaceData(0, done.size, done = done),
        )
    }

    @Composable
    override fun Face(data: TasksFaceData, box: FaceBox, theme: WidgetTheme) = TasksFace(data, box, theme)
}

internal val TASK_ID = ActionParameters.Key<String>("task")
internal val TASK_DONE = ActionParameters.Key<Boolean>("done")
internal val TASK_LOCAL = ActionParameters.Key<Boolean>("local")

/**
 * A tap on a check. It carries what the face asked for, so a second tap before the redraw
 * does not turn the task back.
 */
class TickTask : UmAction() {
    override suspend fun act(context: Context, ws: Workspace, key: WidgetKey, parameters: ActionParameters) {
        val id = parameters[TASK_ID] ?: return
        val done = parameters[TASK_DONE] ?: return
        val pusher = WidgetPusher.of(context) ?: return
        if (parameters[TASK_LOCAL] != false) {
            ws.tasks.setDone(id, done, pusher.now())
            return
        }
        // The tick shows before Google answers, and goes again if Google does not take it.
        val problem = TasksData.google(ws)?.setDone(id, done) { pusher.flush() } ?: return
        // Posted, not waited for: the tap is done either way.
        Handler(Looper.getMainLooper()).post {
            Toast.makeText(context, R.string.w_tasks_refused, Toast.LENGTH_LONG).show()
        }
    }
}

class TasksGlance : UmGlanceWidget(TasksWidget)

class TasksReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = TasksGlance()
}
