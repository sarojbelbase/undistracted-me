package me.undistracted.data.tasks

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.model.tasks.cleanPatch
import me.undistracted.model.tasks.createLocalTask
import me.undistracted.model.tasks.patched
import me.undistracted.model.tasks.sortLocalTasks

/** The local list (`tk`), as app/widgets/tasks/localTasks.js. Google tasks never come here. */
class TasksRepo(ws: Workspace) {
    private val list = ListRepo(ws, "tk", TaskCodec, newestFirst = true)

    /** One change at a time, so two quick taps do not both read the same task. */
    private val changing = Mutex()

    /** The last one changed first, as it is shown. */
    val all: Flow<List<Task>> = list.all.map(::sortLocalTasks)

    suspend fun now(): List<Task> = sortLocalTasks(list.now())

    /** `null` when the title is blank: nothing is saved. [due] is "YYYY-MM-DD". */
    suspend fun add(
        title: String,
        now: Long,
        newId: () -> String,
        notes: String? = null,
        due: String? = null,
    ): Task? {
        val extra = cleanPatch(TaskPatch(notes = notes, due = due))!!
        val task = createLocalTask(title, now, newId).patched(extra)
        if (task.title.isEmpty()) return null
        changing.withLock { list.save(task) }
        return task
    }

    /**
     * As updateLocalTask: a patch that names a field marks the task changed, also with the same
     * value. An empty patch or a blank title writes nothing.
     */
    suspend fun update(id: String, patch: TaskPatch, now: Long): Task? {
        val clean = cleanPatch(patch)?.takeIf { it != TaskPatch() } ?: return null
        return change(id, now) { it.patched(clean) }
    }

    /** Ticks or unticks. The new task, `null` when it is gone. */
    suspend fun toggle(id: String, now: Long): Task? = change(id, now) { it.copy(completed = !it.completed) }

    /** Makes the task [done] or not, as the last tap said. Nothing is written when it is so already. */
    suspend fun setDone(id: String, done: Boolean, now: Long): Unit = changing.withLock {
        val old = list.now().firstOrNull { it.id == id && it.completed != done } ?: return@withLock
        list.save(old.copy(completed = done, updatedAt = now))
    }

    /** The task that was there, for [restore]. */
    suspend fun remove(id: String): Task? = changing.withLock { list.remove(id) }

    /** Undo a [remove]. A task that is there is left as it is. */
    suspend fun restore(task: Task) {
        changing.withLock {
            if (list.now().none { it.id == task.id }) list.restore(task)
        }
    }

    private suspend fun change(id: String, now: Long, change: (Task) -> Task): Task? = changing.withLock {
        val old = list.now().firstOrNull { it.id == id } ?: return@withLock null
        change(old).copy(updatedAt = now).also { list.save(it) }
    }
}

private object TaskCodec : ItemCodec<Task> {
    override fun read(json: JsonObject): Task? = Task.read(json)

    override fun write(item: Task, old: JsonObject?): JsonObject = item.write(old ?: item.json)

    override fun id(item: Task): String = item.id
}

/** The repo of this workspace, made once. */
val Workspace.tasks: TasksRepo get() = repo(TasksRepo::class) { TasksRepo(it) }
