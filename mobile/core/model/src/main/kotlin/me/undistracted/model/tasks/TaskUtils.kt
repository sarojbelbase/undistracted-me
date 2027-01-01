package me.undistracted.model.tasks

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

// app/widgets/tasks/utils.js. taskNotchStats is left out: the Notch needs the extension.

/** Local tasks always carry this list id. */
const val LOCAL_LIST_ID = "local"

fun createLocalTask(title: String?, now: Long, newId: () -> String): Task = Task(
    id = newId(),
    title = jsTrim(title.orEmpty()),
    completed = false,
    due = null,
    notes = null,
    listId = LOCAL_LIST_ID,
    createdAt = now,
    updatedAt = now,
)

fun isLocalTask(task: Task?): Boolean = task?.listId == LOCAL_LIST_ID

/** Newest first by `updatedAt`, then `createdAt`. Stable, so Google tasks keep their order. */
fun sortLocalTasks(tasks: List<Task>): List<Task> = tasks.sortedByDescending { it.updatedAt ?: it.createdAt ?: 0L }

data class Partitioned(val pending: List<Task>, val completed: List<Task>)

fun partitionTasks(tasks: List<Task>): Partitioned {
    val (completed, pending) = tasks.partition { it.completed }
    return Partitioned(pending, completed)
}

fun pendingCount(tasks: List<Task>): Int = tasks.count { !it.completed }

fun searchTasks(tasks: List<Task>, query: String?): List<Task> {
    val q = jsTrim(query.orEmpty()).lowercase()
    if (q.isEmpty()) return tasks
    return tasks.filter { q in it.title.lowercase() }
}

/** [tone] is "today", "overdue" or "later". */
data class DueLabel(val text: String, val tone: String)

private val MONTH_DAY = DateTimeFormatter.ofPattern("MMM d", Locale.US)
private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", Locale.US)
private val WEEKDAY_MONTH_DAY = DateTimeFormatter.ofPattern("EEE, MMM d", Locale.US)
private val DATE = Regex("""(\d{4})[-/]?(\d{1,2})?[-/]?(\d{0,2})""")
private const val NO_DATE = "Invalid Date"

/**
 * The day of [due] as dayjs reads its first 10 characters: Google gives UTC midnight, so the time is
 * never parsed. Months and days out of range run over. `null` for what is no date.
 */
private fun dueDay(due: String): LocalDate? {
    val (y, m, d) = DATE.matchEntire(due.take(10).trimEnd('T', 't', ' '))?.destructured ?: return null
    return LocalDate.of(y.toInt(), 1, 1)
        .plusMonths((m.toIntOrNull() ?: 1) - 1L)
        .plusDays((d.toIntOrNull() ?: 1) - 1L)
}

fun dueLabel(due: String?, now: Long, zone: ZoneId): DueLabel? {
    if (due.isNullOrEmpty()) return null
    val day = dueDay(due) ?: return DueLabel(NO_DATE, "later")
    val diff = ChronoUnit.DAYS.between(Instant.ofEpochMilli(now).atZone(zone).toLocalDate(), day)
    return when {
        diff == 0L -> DueLabel("Today", "today")
        diff == 1L -> DueLabel("Tomorrow", "later")
        diff < 0 -> DueLabel(MONTH_DAY.format(day), "overdue")
        else -> DueLabel((if (diff < 7) WEEKDAY else MONTH_DAY).format(day), "later")
    }
}

/** The longer label of the full view. */
fun dueDetail(due: String?, now: Long, zone: ZoneId): DueLabel? {
    val short = dueLabel(due, now, zone) ?: return null
    val day = dueDay(due!!)
    if (short.tone == "overdue") return DueLabel("Overdue \u00B7 ${MONTH_DAY.format(day)}", "overdue")
    if (short.text == "Today" || short.text == "Tomorrow") return short
    return DueLabel(day?.let(WEEKDAY_MONTH_DAY::format) ?: NO_DATE, short.tone)
}

/** Google wants RFC 3339 for `due`, the date picker gives "YYYY-MM-DD". */
fun dueToRfc3339(date: String?): String? = if (date.isNullOrEmpty()) null else "${date}T00:00:00.000Z"

/** What to change. `null` leaves a field as it is, "" clears the notes or the due date. */
data class TaskPatch(val title: String? = null, val notes: String? = null, val due: String? = null)

/** The trimming of `update` in useTasks.js. `null` when a title was given and it is blank. */
fun cleanPatch(patch: TaskPatch): TaskPatch? {
    val title = patch.title?.let(::jsTrim)
    if (title != null && title.isEmpty()) return null
    return TaskPatch(title, patch.notes?.let(::jsTrim), patch.due)
}

/** [task] with a cleaned [patch] in it. */
fun Task.patched(patch: TaskPatch): Task = copy(
    title = patch.title ?: title,
    notes = if (patch.notes == null) notes else patch.notes.ifEmpty { null },
    due = if (patch.due == null) due else patch.due.ifEmpty { null },
)

private const val JS_SPACE = "\t\n\u000B\u000C\r \u00A0\u1680\u2028\u2029\u202F\u205F\u3000\uFEFF"

/** `String.prototype.trim` of JavaScript. */
internal fun jsTrim(s: String): String = s.trim { it in JS_SPACE || it in '\u2000'..'\u200A' }
