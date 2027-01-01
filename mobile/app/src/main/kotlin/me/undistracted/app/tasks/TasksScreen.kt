package me.undistracted.app.tasks

import android.view.accessibility.AccessibilityManager
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MenuDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmCheck
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmLoadable
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.design.ui.umAge
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.dueDetail
import me.undistracted.model.tasks.partitionTasks
import me.undistracted.model.tasks.pendingCount
import me.undistracted.model.tasks.searchTasks
import me.undistracted.design.R as DesignR

/** How many done tasks are listed under the open ones. A search shows every hit. */
internal const val DONE_SHOWN = 10

/** True while TalkBack, or another reader that explores by touch, is on. */
@Composable
private fun touchExploration(): Boolean {
    val manager = LocalContext.current.getSystemService(AccessibilityManager::class.java)
    var on by remember { mutableStateOf(manager.isTouchExplorationEnabled) }
    DisposableEffect(manager) {
        val listener = AccessibilityManager.TouchExplorationStateChangeListener { on = it }
        manager.addTouchExplorationStateChangeListener(listener)
        onDispose { manager.removeTouchExplorationStateChangeListener(listener) }
    }
    return on
}

@Composable
internal fun TasksScreen(
    state: TasksState,
    act: (TasksAct) -> Unit,
    back: () -> Unit,
    optionButtons: Boolean = touchExploration(),
) {
    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
            Header(state, act, back)
            if (!state.loading) Body(state, act, optionButtons, Modifier.weight(1f))
        }
        Column(Modifier.align(Alignment.BottomCenter), horizontalAlignment = Alignment.CenterHorizontally) {
            if (state.refused) {
                UmNotice(
                    stringResource(R.string.tasks_failed_change),
                    Modifier.widthIn(max = 480.dp).padding(horizontal = 16.dp, vertical = 8.dp),
                    UmTone.Danger,
                ) {
                    UmButton(
                        stringResource(R.string.tasks_ok),
                        { act(TasksAct.RefusedSeen) },
                        kind = UmButtonKind.Ghost,
                        size = UmButtonSize.Sm,
                    )
                }
            }
            state.deleted?.let {
                UmUndoBar(
                    stringResource(R.string.tasks_deleted, it.task.title),
                    onUndo = { act(TasksAct.Undo) },
                    onGone = { act(TasksAct.UndoGone) },
                    id = it.n,
                )
            }
        }
    }
}

@Composable
private fun Header(state: TasksState, act: (TasksAct) -> Unit, back: () -> Unit) {
    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp), Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), back)
            BasicText(
                stringResource(R.string.tasks_title),
                Modifier.weight(1f).semantics { heading() },
                UmTheme.type.heading.copy(fontSize = 22.sp),
            )
            UmIconButton(UmIcons.PlusLg, stringResource(R.string.tasks_add), { act(TasksAct.Add) }, accent = true)
        }
        @Composable
        fun option(list: TaskList, name: Int, tasks: List<Task>): UmOption<TaskList> {
            val count = pendingCount(tasks)
            val words = stringResource(name)
            return UmOption(list, if (count == 0) words else stringResource(R.string.tasks_count, words, count))
        }
        UmSegmented(
            listOf(
                option(TaskList.Google, R.string.tasks_google, state.googleTasks),
                option(TaskList.Local, R.string.tasks_local, state.local),
            ),
            state.list,
            { act(TasksAct.Pick(it)) },
            stringResource(R.string.tasks_lists),
        )
        UmSearchField(state.query, { act(TasksAct.Query(it)) }, label = stringResource(R.string.tasks_search))
    }
}

@Composable
private fun Body(state: TasksState, act: (TasksAct) -> Unit, optionButtons: Boolean, modifier: Modifier) {
    val google = state.list == TaskList.Google
    val centre = modifier.fillMaxWidth()
    if (google && state.connection != Connection.Yes) {
        if (state.connection == null) {
            UmLoadable<Unit>(null, {}, centre) {}
            return
        }
        UmEmpty(
            stringResource(R.string.tasks_connect),
            centre,
            text = stringResource(R.string.tasks_connect_text),
            icon = UmIcons.GoogleIcon,
        ) {
            UmButton(
                stringResource(R.string.tasks_connect),
                { act(TasksAct.Connect) },
                kind = UmButtonKind.Primary,
                size = UmButtonSize.Sm,
            )
        }
        return
    }
    if (google && state.googleTasks.isEmpty() && googleHasNothing(state, act, centre)) return

    val searching = state.query.isNotBlank()
    val found = searchTasks(state.shown, state.query)
    val (pending, completed) = partitionTasks(found)
    LazyColumn(centre, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp)) {
        val at = state.google?.at
        if (google && at != null) item(key = "fresh") { Freshness(state, at, act) }
        if (searching) {
            item(key = "results") {
                Part(stringResource(R.string.tasks_results), pluralStringResource(R.plurals.tasks_found, found.size, found.size))
            }
        }
        if (found.isEmpty()) {
            item(key = "empty") {
                if (searching) {
                    UmEmpty(
                        stringResource(R.string.tasks_no_match),
                        text = stringResource(R.string.tasks_no_match_text),
                        icon = UmIcons.ListCheck,
                    ) {
                        UmButton(
                            stringResource(R.string.tasks_search_clear),
                            { act(TasksAct.Query("")) },
                            kind = UmButtonKind.Ghost,
                            size = UmButtonSize.Sm,
                        )
                    }
                } else {
                    UmEmpty(
                        stringResource(if (google) R.string.tasks_none_google else R.string.tasks_none_local),
                        text = stringResource(R.string.tasks_none_text),
                        icon = UmIcons.ListCheck,
                    )
                }
            }
        }
        items(pending, key = { it.id }) { TaskRow(it, state, act, optionButtons) }
        if (completed.isNotEmpty()) {
            item(key = "done") { Part(stringResource(R.string.tasks_done), completed.size.toString()) }
            items(if (searching) completed else completed.take(DONE_SHOWN), key = { it.id }) {
                TaskRow(it, state, act, optionButtons)
            }
        }
    }
}

/** The states of a Google list without rows. False when it is simply empty. */
@Composable
private fun googleHasNothing(state: TasksState, act: (TasksAct) -> Unit, modifier: Modifier): Boolean {
    val problem = state.google?.problem
    val retry: @Composable () -> Unit = {
        UmButton(
            stringResource(DesignR.string.ui_try_again),
            { act(TasksAct.Refresh) },
            kind = UmButtonKind.Soft,
            size = UmButtonSize.Sm,
        )
    }
    when {
        !state.online -> UmEmpty(
            stringResource(DesignR.string.ui_offline_title),
            modifier,
            text = stringResource(DesignR.string.ui_offline_text),
            action = retry,
        )
        problem != null && !state.refreshing -> UmEmpty(
            stringResource(R.string.tasks_failed_title),
            modifier,
            text = stringResource(R.string.tasks_failed_text),
            icon = UmIcons.GoogleIcon,
            action = retry,
        )
        state.google?.value == null -> UmLoadable<Unit>(null, {}, modifier) {}
        else -> return false
    }
    return true
}

/** How old the Google list is, and a way to ask for a newer one. */
@Composable
private fun Freshness(state: TasksState, at: Long, act: (TasksAct) -> Unit) {
    val age = umAge(at, state.now)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp),
        Arrangement.spacedBy(8.dp, Alignment.End),
        Alignment.CenterVertically,
    ) {
        val words = if (state.online) {
            stringResource(R.string.tasks_updated, age)
        } else {
            stringResource(DesignR.string.ui_offline_mark, age)
        }
        BasicText(words, Modifier.weight(1f, fill = false), UmTheme.type.rowMeta)
        if (state.online) {
            UmIconButton(
                UmIcons.ArrowClockwise,
                stringResource(R.string.tasks_refresh),
                { act(TasksAct.Refresh) },
                enabled = !state.refreshing,
            )
        }
    }
}

@Composable
private fun Part(title: String, count: String) {
    Row(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 4.dp), Arrangement.SpaceBetween) {
        BasicText(title, Modifier.semantics { heading() }, UmTheme.type.label)
        BasicText(count, style = UmTheme.type.label)
    }
}

/** A tap edits, a hold opens the options. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TaskRow(task: Task, state: TasksState, act: (TasksAct) -> Unit, optionButton: Boolean) {
    val colors = UmTheme.colors
    var menu by remember { mutableStateOf(false) }
    val done = task.completed
    val due = if (done) null else dueDetail(task.due, state.now, state.zone)
    Column {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            UmCheck(
                done,
                { act(TasksAct.Toggle(task)) },
                stringResource(if (done) R.string.tasks_check_open else R.string.tasks_check_done, task.title),
            )
            Column(
                Modifier
                    .weight(1f)
                    .combinedClickable(
                        onClickLabel = stringResource(R.string.tasks_edit),
                        onLongClickLabel = stringResource(R.string.tasks_options),
                        onLongClick = { menu = true },
                        onClick = { act(TasksAct.Edit(task.id)) },
                    )
                    .heightIn(min = 48.dp)
                    .padding(start = 4.dp, top = 8.dp, bottom = 8.dp),
                Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
            ) {
                BasicText(
                    task.title,
                    style = UmTheme.type.body.copy(
                        color = if (done) colors.ink5 else colors.ink1,
                        textDecoration = if (done) TextDecoration.LineThrough else null,
                    ),
                )
                if (due != null) {
                    BasicText(
                        due.text,
                        style = UmTheme.type.rowMeta.copy(
                            color = when (due.tone) {
                                "overdue" -> colors.danger
                                "today" -> colors.accent
                                else -> colors.ink4
                            },
                        ),
                    )
                }
                val notes = task.notes?.trim().orEmpty()
                if (notes.isNotEmpty()) {
                    BasicText(
                        notes,
                        style = UmTheme.type.rowMeta.copy(color = colors.ink5),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Box {
                if (optionButton) {
                    UmIconButton(
                        UmIcons.ListNested,
                        stringResource(R.string.tasks_options_for, task.title),
                        { menu = true },
                    )
                }
                Options(task, menu, { menu = false }, act)
            }
        }
        UmDivider(seed = task.id)
    }
}

@Composable
private fun Options(task: Task, open: Boolean, close: () -> Unit, act: (TasksAct) -> Unit) {
    val colors = UmTheme.colors
    DropdownMenu(open, close, containerColor = colors.modalBg.copy(alpha = 1f)) {
        @Composable
        fun item(words: Int, enabled: Boolean = true, danger: Boolean = false, chosen: () -> Unit = {}) {
            val ink = if (danger) colors.danger else colors.ink1
            DropdownMenuItem(
                text = { BasicText(stringResource(words), style = UmTheme.type.body.copy(color = if (enabled) ink else colors.ink6)) },
                onClick = {
                    close()
                    chosen()
                },
                enabled = enabled,
                colors = MenuDefaults.itemColors(),
            )
        }
        item(R.string.tasks_edit) { act(TasksAct.Edit(task.id)) }
        // Pinning comes with the countdown screens.
        if (!task.due.isNullOrEmpty()) item(R.string.tasks_pin, enabled = false)
        item(R.string.tasks_delete, danger = true) { act(TasksAct.Delete(task)) }
    }
}
