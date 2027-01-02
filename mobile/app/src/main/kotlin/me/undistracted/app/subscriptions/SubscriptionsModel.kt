package me.undistracted.app.subscriptions

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import me.undistracted.data.store.Workspace
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.model.subscriptions.Bill
import me.undistracted.model.subscriptions.CurrencyTotal
import me.undistracted.model.subscriptions.Subscription
import me.undistracted.model.subscriptions.computeRows
import me.undistracted.model.subscriptions.totalsByCurrency

/** Rows shown before "Show all". */
internal const val ROW_LIMIT = 5

/** What was just removed and can be put back. [number] tells one removal from the next. */
data class Removed(val item: Subscription, val number: Int)

data class SubscriptionsState(
    val loading: Boolean = true,
    val all: List<Subscription> = emptyList(),
    /** What the smallest widget shows: the total, else the next bill. */
    val smallestTotal: Boolean = true,
    val today: LocalDate = LocalDate.ofEpochDay(0),
    val query: String = "",
    val showAll: Boolean = false,
    val removed: Removed? = null,
    val failed: Boolean = false,
) {
    val rows: List<Bill> by lazy { computeRows(all, today) }

    val totals: List<CurrencyTotal> by lazy { totalsByCurrency(all) }

    val found: List<Bill> by lazy {
        val q = query.trim().lowercase()
        if (q.isEmpty()) rows else rows.filter { q in it.sub.name.lowercase() }
    }

    val shown: List<Bill> get() = if (showAll || query.isNotBlank()) found else found.take(ROW_LIMIT)
}

sealed interface SubscriptionsAct {
    data object Back : SubscriptionsAct
    data object Add : SubscriptionsAct
    data class Edit(val id: String) : SubscriptionsAct
    data object OpenSettings : SubscriptionsAct
    data class Pause(val id: String) : SubscriptionsAct
    data class Delete(val id: String) : SubscriptionsAct
    data object Undo : SubscriptionsAct
    data object UndoGone : SubscriptionsAct
    data class Query(val text: String) : SubscriptionsAct
    data object ShowAll : SubscriptionsAct
    data class Smallest(val total: Boolean) : SubscriptionsAct
    data object Refresh : SubscriptionsAct
}

private data class Ui(val removed: Removed? = null, val failed: Boolean = false, val tick: Int = 0)

/** The subscriptions of one profile, [workspace]. */
class SubscriptionsModel(
    private val saved: SavedStateHandle,
    val workspace: Workspace,
    private val now: () -> Long,
    private val zone: () -> ZoneId,
) : ViewModel() {

    private val ui = MutableStateFlow(Ui())
    private val repo by lazy { workspace.subscriptions }

    val state: StateFlow<SubscriptionsState> = combine(
        combine(repo.all, repo.showMonthlyTotal()) { all, total -> all to total },
        saved.getStateFlow("query", ""),
        saved.getStateFlow("all", false),
        ui,
    ) { (all, total), query, showAll, ui ->
        SubscriptionsState(
            loading = false,
            all = all,
            smallestTotal = total,
            today = Instant.ofEpochMilli(now()).atZone(zone()).toLocalDate(),
            query = query,
            showAll = showAll,
            removed = ui.removed,
            failed = ui.failed,
        )
    }.flowOn(Dispatchers.Default).stateIn(viewModelScope, SharingStarted.Eagerly, SubscriptionsState())

    fun act(act: SubscriptionsAct) {
        when (act) {
            is SubscriptionsAct.Query -> saved["query"] = act.text
            SubscriptionsAct.ShowAll -> saved["all"] = true
            is SubscriptionsAct.Pause -> run {
                val sub = repo.now().firstOrNull { it.id == act.id } ?: return@run
                repo.save(sub.copy(paused = !sub.paused))
            }
            is SubscriptionsAct.Delete -> run {
                val gone = repo.remove(act.id) ?: return@run
                ui.update { it.copy(removed = Removed(gone, it.tick + 1), tick = it.tick + 1) }
            }
            SubscriptionsAct.Undo -> {
                val removed = ui.value.removed ?: return
                ui.update { it.copy(removed = null) }
                run { repo.restore(removed.item) }
            }
            SubscriptionsAct.UndoGone -> ui.update { it.copy(removed = null) }
            is SubscriptionsAct.Smallest -> run { repo.setShowMonthlyTotal(act.total) }
            SubscriptionsAct.Refresh -> ui.update { it.copy(tick = it.tick + 1) }
            // The page opens these.
            SubscriptionsAct.Back, SubscriptionsAct.Add, is SubscriptionsAct.Edit, SubscriptionsAct.OpenSettings -> Unit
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
