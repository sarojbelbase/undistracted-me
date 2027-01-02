package me.undistracted.app.countdown

import androidx.lifecycle.SavedStateHandle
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
import me.undistracted.data.countdown.countdownSources
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.countdown.removeCountdown
import me.undistracted.data.countdown.restoreCountdown
import me.undistracted.data.store.Workspace
import me.undistracted.model.countdown.Countdown
import me.undistracted.model.countdown.Pick
import me.undistracted.model.countdown.PinChoice
import me.undistracted.model.countdown.Shown
import me.undistracted.model.countdown.localMs
import me.undistracted.model.countdown.nextOccurrence
import me.undistracted.model.countdown.pickTarget
import me.undistracted.model.countdown.pinChoices
import me.undistracted.model.countdown.pinKey
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.countdown.CountData
import me.undistracted.widgets.countdown.CountdownWidget

/** One countdown of the list, as the screen shows it. */
data class CountRow(val item: Countdown, val face: CountData, val over: Boolean)

data class Removed(val item: Countdown, val number: Int)

data class CountdownState(
    val loading: Boolean = true,
    val rows: List<CountRow> = emptyList(),
    /** What the widget shows now. */
    val hero: CountData? = null,
    val choices: List<PinChoice> = emptyList(),
    /** The key of the stored pin, "" for Automatic. */
    val pinned: String = "",
    /** The countdown widgets of the extension, one or more. */
    val widgets: List<String> = listOf("countdown"),
    val removed: Removed? = null,
    val failed: Boolean = false,
)

sealed interface CountdownAct {
    data object Back : CountdownAct
    data object Add : CountdownAct
    data class Edit(val id: String) : CountdownAct
    data class Delete(val id: String) : CountdownAct
    data object Undo : CountdownAct
    data object UndoGone : CountdownAct
    /** [key] of a choice, "" for Automatic, on the countdown widget [widget]. */
    data class Pin(val key: String, val widget: String) : CountdownAct
    data object Refresh : CountdownAct
}

private data class Ui(val removed: Removed? = null, val failed: Boolean = false, val tick: Int = 0)

/** The countdowns of one profile. [instance] is the widget that asked for the screen. */
class CountdownModel(
    @Suppress("unused") private val saved: SavedStateHandle,
    val workspace: Workspace,
    private val instance: String?,
    private val now: () -> Long,
    private val zone: () -> ZoneId,
) : ViewModel() {

    private val ui = MutableStateFlow(Ui())
    private val repo by lazy { workspace.countdowns }

    private val widgets = workspace.regs.table("w/").map {
        Bindings.instances(workspace, "countdown").ifEmpty { listOf("countdown") }
    }

    private val shownOn: String get() = instance ?: "countdown"

    val state: StateFlow<CountdownState> = combine(
        combine(workspace.countdownSources(), repo.pin(shownOn), widgets) { from, pin, widgets -> Triple(from, pin, widgets) },
        ui,
    ) { (from, pin, widgets), ui ->
        val at = now()
        val zone = zone()
        val pick = pickTarget(pin, from.events, from.custom, at, zone)
        CountdownState(
            loading = false,
            rows = rows(from.custom, at, zone),
            hero = pick.shown?.let { CountdownWidget.dataOf(pick, at, zone, clock = false) }
                ?: CountData(empty = true, gone = pick.gone),
            choices = pinChoices(from.custom, from.events, from.days, at, zone),
            pinned = pinKey(pin).orEmpty(),
            widgets = widgets,
            removed = ui.removed,
            failed = ui.failed,
        )
    }.flowOn(Dispatchers.Default).stateIn(viewModelScope, SharingStarted.Eagerly, CountdownState())

    fun act(act: CountdownAct) {
        when (act) {
            is CountdownAct.Delete -> run {
                val gone = workspace.removeCountdown(act.id) ?: return@run
                ui.update { it.copy(removed = Removed(gone, it.tick + 1), tick = it.tick + 1) }
            }
            CountdownAct.Undo -> {
                val removed = ui.value.removed ?: return
                ui.update { it.copy(removed = null) }
                run { workspace.restoreCountdown(removed.item) }
            }
            CountdownAct.UndoGone -> ui.update { it.copy(removed = null) }
            is CountdownAct.Pin -> run {
                val pin = state.value.choices.firstOrNull { it.key == act.key }?.pin
                if (act.key.isNotEmpty() && pin == null) return@run
                if (pinKey(repo.pin(act.widget).first()).orEmpty() != act.key) repo.setPin(act.widget, pin)
            }
            CountdownAct.Refresh -> ui.update { it.copy(tick = it.tick + 1) }
            // The page opens these.
            CountdownAct.Back, CountdownAct.Add, is CountdownAct.Edit -> Unit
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

/** Coming soonest first, then those that count up (newest first), then those that are over. */
internal fun rows(custom: List<Countdown>, now: Long, zone: ZoneId): List<CountRow> = custom.mapNotNull { cd ->
    val since = cd.mode == "since"
    val at = runCatching {
        if (since) localMs(cd.targetDate, cd.targetTime.ifEmpty { "00:00" }, zone) else nextOccurrence(cd, now, zone)
    }.getOrNull() ?: return@mapNotNull null
    val over = !since && at < now && (cd.repeat.isEmpty() || cd.repeat == "none")
    val face = CountdownWidget.dataOf(Pick(Shown(cd.id, cd.title, at, since, cd.targetTime)), now, zone, clock = false)
    Triple(CountRow(cd, face, over), at, if (over) 2 else if (since) 1 else 0)
}.sortedWith(compareBy<Triple<CountRow, Long, Int>> { it.third }.thenBy { if (it.third == 0) it.second else -it.second })
    .map { it.first }
