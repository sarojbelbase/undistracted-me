package me.undistracted.app.tasks

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import java.time.Instant
import java.time.LocalDate
import java.time.ZonedDateTime
import java.time.chrono.IsoChronology
import java.time.format.DateTimeFormatterBuilder
import java.time.format.FormatStyle
import java.util.Locale
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmDateMode
import me.undistracted.design.ui.UmDateTime
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSegmentedDateTime
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.model.tasks.isLocalTask
import me.undistracted.model.time.TypedOptions
import me.undistracted.model.time.readTitle
import me.undistracted.model.time.withoutSpans

/** What the dialog needs to know before it shows. */
internal data class TaskDialogState(
    val ready: Boolean = false,
    /** The task being edited, null when adding. */
    val task: Task? = null,
    val connected: Boolean = false,
    val online: Boolean = true,
    val titleDates: Boolean = true,
    val clock24: Boolean = true,
    val dateFormat: String = "gregorian",
    val busy: Boolean = false,
    @StringRes val error: Int? = null,
    val done: Boolean = false,
)

/** What is saved: [due] is "YYYY-MM-DD" or empty. */
internal data class TaskForm(val title: String, val notes: String, val due: String, val list: TaskList)

/** "YYYY-MM-DD" of a local date or of Google's midnight in UTC. */
internal val Task?.dueDay: String get() = this?.due?.take(10).orEmpty()

internal class TaskDialogModel(private val parts: TaskParts) : ViewModel() {
    private val shown = MutableStateFlow(TaskDialogState())
    val state: StateFlow<TaskDialogState> = shown.asStateFlow()

    fun load(id: String?) {
        if (shown.value.ready || shown.value.done) return
        viewModelScope.launch {
            val connection = parts.connection()
            val task = id?.let { wanted ->
                parts.repo.now().firstOrNull { it.id == wanted }
                    ?: parts.google?.state?.first()?.value?.firstOrNull { it.id == wanted }
            }
            if (id != null && task == null) {
                // It is gone: nothing to edit.
                shown.update { it.copy(done = true) }
                return@launch
            }
            fun text(value: Any?) = (value as? JsonPrimitive)?.contentOrNull
            val titleDates = (parts.setting("titleDates") as? JsonPrimitive)?.booleanOrNull ?: true
            val clock24 = text(parts.setting("clockFormat")) != "12h"
            val dateFormat = text(parts.setting("dateFormat")) ?: "gregorian"
            shown.update {
                it.copy(
                    ready = true,
                    task = task,
                    connected = connection == Connection.Yes,
                    online = parts.online.isOnline(),
                    titleDates = titleDates,
                    clock24 = clock24,
                    dateFormat = dateFormat,
                )
            }
        }
    }

    fun save(form: TaskForm) {
        if (shown.value.busy) return
        shown.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            val error = try {
                write(form)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                R.string.tasks_failed_change
            }
            shown.update { it.copy(busy = false, error = error, done = error == null) }
        }
    }

    /** Null when all is saved, else the words for what Google did not take. */
    private suspend fun write(form: TaskForm): Int? {
        val old = shown.value.task
        val notes = form.notes.trim()
        if (old == null) {
            if (form.list == TaskList.Google && parts.google != null) {
                parts.google.add(form.title, notes, form.due) ?: return null
                return if (parts.online.isOnline()) R.string.tasks_failed_add else R.string.tasks_failed_offline
            }
            parts.repo.add(form.title, parts.now(), parts.newId, notes, form.due)
            return null
        }
        // Only what was really changed, or the task would jump to the top.
        val patch = TaskPatch(
            title = form.title.trim().takeIf { it.isNotEmpty() && it != old.title.trim() },
            notes = notes.takeIf { it != old.notes.orEmpty().trim() },
            due = form.due.takeIf { it != old.dueDay },
        )
        if (patch == TaskPatch()) return null
        if (isLocalTask(old)) {
            parts.repo.update(old.id, patch, parts.now())
            return null
        }
        return parts.google?.update(old.id, patch)?.let { R.string.tasks_failed_change }
    }
}

/** Add ([id] null) or edit a task. [start] is the list that is on screen. */
@Composable
internal fun TaskDialog(parts: TaskParts, id: String?, close: () -> Unit, start: TaskList? = null) {
    // One model for each opening, which rotation keeps: what was saved last time is not seen again.
    val opening = rememberSaveable { UUID.randomUUID().toString() }
    val model = viewModel(key = "task-dialog-$opening") { TaskDialogModel(parts) }
    val state by model.state.collectAsStateWithLifecycle()
    LaunchedEffect(state.done) {
        if (state.done) close() else model.load(id)
    }
    if (state.ready && !state.done) {
        TaskDialogForm(state, Instant.ofEpochMilli(parts.now()).atZone(parts.zone()), close, model::save, start)
    }
}

/** 3/4 is April 3 or March 4: as the language of the phone writes it. */
private fun monthFirst(): Boolean {
    val pattern = DateTimeFormatterBuilder
        .getLocalizedDateTimePattern(FormatStyle.SHORT, null, IsoChronology.INSTANCE, Locale.getDefault())
    return pattern.indexOf('M') < pattern.indexOf('d')
}

@Composable
internal fun TaskDialogForm(
    state: TaskDialogState,
    now: ZonedDateTime,
    close: () -> Unit,
    save: (TaskForm) -> Unit,
    start: TaskList? = null,
) {
    val old = state.task
    var title by rememberSaveable { mutableStateOf(old?.title.orEmpty()) }
    var notes by rememberSaveable { mutableStateOf(old?.notes.orEmpty()) }
    var due by rememberSaveable { mutableStateOf(old.dueDay) }
    var list by rememberSaveable {
        val wanted = start ?: TaskList.Google
        mutableStateOf(if (state.connected && state.online) wanted else TaskList.Local)
    }
    // Words the person wants to stay words.
    var kept by rememberSaveable { mutableStateOf(listOf<String>()) }

    val options = TypedOptions(clock24 = state.clock24, monthFirst = monthFirst(), want = "date")
    fun pieces(text: String, spans: List<Pair<Int, Int>>) = spans.map { (a, b) -> text.substring(a, b).trim().lowercase() }
    // A saved name was left that way on purpose: none of its words are read again.
    val own = remember(old) {
        val said = mutableListOf<String>()
        val name = old?.title.orEmpty()
        repeat(5) {
            val found = readTitle(name, now, options.copy(skip = said.toList())) ?: return@repeat
            said += pieces(name, found.spans)
        }
        said.toList()
    }
    val found = if (state.titleDates) readTitle(title, now, options.copy(skip = own + kept)) else null
    val name = found?.let { withoutSpans(title, it.spans) } ?: title
    val day = found?.date ?: due
    val dirty = title != old?.title.orEmpty() || notes != old?.notes.orEmpty() || due != old.dueDay

    val adding = old == null
    val focus = remember { FocusRequester() }
    // A new task starts in its name. Asked once the field is there: the sheet is its own window.
    var placed by remember { mutableStateOf(false) }
    if (adding && placed) {
        LaunchedEffect(Unit) { focus.requestFocus() }
    }

    val titleLabel = stringResource(R.string.tasks_field_title)
    val dueLabel = stringResource(R.string.tasks_field_due)
    val lists = listOf(
        UmOption(TaskList.Local, stringResource(R.string.tasks_local)),
        UmOption(TaskList.Google, stringResource(R.string.tasks_google)),
    )
    UmStepDialog(
        title = stringResource(if (adding) R.string.tasks_new_title else R.string.tasks_edit_title),
        subtitle = stringResource(if (adding) R.string.tasks_new_subtitle else R.string.tasks_edit_subtitle),
        icon = UmIcons.CheckCircleFill,
        steps = listOf(
            UmStep(titleLabel, valid = title.isNotBlank()) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    UmField(
                        title,
                        { title = it },
                        titleLabel,
                        Modifier.focusRequester(focus).onGloballyPositioned { placed = true },
                        placeholder = stringResource(R.string.tasks_field_title_hint),
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                    )
                    if (found != null) {
                        UmButton(
                            stringResource(R.string.tasks_keep_words, found.words),
                            { kept = kept + pieces(title, found.spans) },
                            kind = UmButtonKind.Soft,
                            size = UmButtonSize.Sm,
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    UmSegmentedDateTime(
                        UmDateTime(date = day.takeIf { it.isNotEmpty() }?.let { runCatching { LocalDate.parse(it) }.getOrNull() }),
                        { value ->
                            // Picked by hand it wins, and the words leave the name.
                            if (found != null) title = name
                            due = value.date?.toString().orEmpty()
                        },
                        dueLabel,
                        now.toLocalDate(),
                        Modifier.fillMaxWidth(),
                        mode = UmDateMode.Date,
                        dateFormat = state.dateFormat,
                    )
                    if (day.isNotEmpty()) {
                        val clear = stringResource(R.string.tasks_field_due_clear)
                        UmButton(
                            stringResource(R.string.tasks_field_due_clear_short),
                            {
                                if (found != null) kept = kept + pieces(title, found.spans)
                                due = ""
                            },
                            Modifier.semantics { contentDescription = clear },
                            kind = UmButtonKind.Ghost,
                            size = UmButtonSize.Sm,
                        )
                    }
                }
                if (adding && state.connected) {
                    val label = stringResource(R.string.tasks_field_list)
                    UmSection(label) { UmSegmented(lists, list, { list = it }, label) }
                }
                UmField(
                    notes,
                    { notes = it },
                    stringResource(R.string.tasks_field_note),
                    placeholder = stringResource(R.string.tasks_field_note_hint),
                    singleLine = false,
                    minLines = 3,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                )
            },
        ),
        onClose = close,
        submit = stringResource(
            when {
                state.busy -> R.string.tasks_saving
                adding -> R.string.tasks_submit
                else -> R.string.tasks_save
            },
        ),
        onSubmit = { save(TaskForm(name, notes, day, if (state.connected) list else TaskList.Local)) },
        dirty = dirty,
        busy = state.busy,
        error = state.error?.let { stringResource(it) },
    )
}
