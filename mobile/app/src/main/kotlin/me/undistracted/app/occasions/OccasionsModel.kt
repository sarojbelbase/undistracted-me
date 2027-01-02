package me.undistracted.app.occasions

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.ZoneId
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.occasions.OccasionsData
import me.undistracted.data.occasions.allDays
import me.undistracted.data.occasions.occasions
import me.undistracted.data.store.Workspace
import me.undistracted.model.countdown.occasionPin
import me.undistracted.model.countdown.pinKey
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.computeUpcoming
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.occasions.DayRow
import me.undistracted.widgets.occasions.OccasionsWidget

data class DayItem(val day: Occasion, val row: DayRow, val counted: Boolean)

data class Removed(val item: Occasion, val number: Int)

data class OccasionsState(
    val loading: Boolean = true,
    val days: List<DayItem> = emptyList(),
    val widgets: List<String> = listOf("countdown"),
    val removed: Removed? = null,
    val failed: Boolean = false,
)

sealed interface OccasionsAct {
    data object Back : OccasionsAct
    data object Add : OccasionsAct
    data class Edit(val id: String) : OccasionsAct
    data class Delete(val id: String) : OccasionsAct
    data object Undo : OccasionsAct
    data object UndoGone : OccasionsAct
    /** Count down to the day [id] on the countdown widget [widget], or stop when it does already. */
    data class Count(val id: String, val widget: String) : OccasionsAct
    data object Refresh : OccasionsAct
}

private data class Ui(val removed: Removed? = null, val failed: Boolean = false, val tick: Int = 0)

/** The special days of one profile. */
class OccasionsModel(
    val workspace: Workspace,
    private val now: () -> Long,
    private val zone: () -> ZoneId,
) : ViewModel() {

    private val ui = MutableStateFlow(Ui())
    private val repo by lazy { workspace.occasions }

    private val widgets = workspace.regs.table("w/").map {
        Bindings.instances(workspace, "countdown").ifEmpty { listOf("countdown") }
    }

    /** The day keys that some countdown widget is pinned to. */
    private val pins = combine(workspace.regs.table("k/"), widgets) { _, widgets ->
        widgets.mapNotNull { pinKey(workspace.countdowns.pin(it).first()) }.toSet()
    }

    val state: StateFlow<OccasionsState> = combine(workspace.allDays(), widgets, pins, ui) { days, widgets, pins, ui ->
        val at = now()
        val upcoming = computeUpcoming(days, at, zone(), Int.MAX_VALUE).map { it.occasion }
        val rows = OccasionsWidget.dataOf(upcoming, at, zone(), most = Int.MAX_VALUE).rows
        OccasionsState(
            loading = false,
            days = upcoming.zip(rows) { day, row -> DayItem(day, row, "occasion:${day.id}" in pins) },
            widgets = widgets,
            removed = ui.removed,
            failed = ui.failed,
        )
    }.flowOn(Dispatchers.Default).stateIn(viewModelScope, SharingStarted.Eagerly, OccasionsState())

    fun act(act: OccasionsAct) {
        when (act) {
            is OccasionsAct.Delete -> run {
                val gone = repo.remove(act.id) ?: return@run
                ui.update { it.copy(removed = Removed(gone, it.tick + 1), tick = it.tick + 1) }
            }
            OccasionsAct.Undo -> {
                val removed = ui.value.removed ?: return
                ui.update { it.copy(removed = null) }
                run { repo.restore(removed.item) }
            }
            OccasionsAct.UndoGone -> ui.update { it.copy(removed = null) }
            is OccasionsAct.Count -> run {
                val day = state.value.days.firstOrNull { it.day.id == act.id }?.day ?: return@run
                val choice = occasionPin(day, now(), zone())
                val countdowns = workspace.countdowns
                val on = pinKey(countdowns.pin(act.widget).first()) == choice.key
                countdowns.setPin(act.widget, choice.pin.takeUnless { on })
            }
            OccasionsAct.Refresh -> {
                ui.update { it.copy(tick = it.tick + 1) }
                viewModelScope.launch(Dispatchers.IO) { OccasionsData.refreshIfDue(workspace) }
            }
            // The page opens these.
            OccasionsAct.Back, OccasionsAct.Add, is OccasionsAct.Edit -> Unit
        }
    }

    /** A failure is words on the page, never a closed app. */
    private fun run(block: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                ui.update { it.copy(failed = false) }
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                ui.update { it.copy(failed = true) }
            }
        }
    }
}
