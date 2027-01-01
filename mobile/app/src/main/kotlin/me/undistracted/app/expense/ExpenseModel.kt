package me.undistracted.app.expense

import androidx.annotation.StringRes
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.coroutines.cancellation.CancellationException
import kotlin.random.Random
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.data.expense.ExpenseList
import me.undistracted.data.expense.expenses
import me.undistracted.data.store.Workspace
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.RANGE_CONFIG
import me.undistracted.model.expense.categoryInfo
import me.undistracted.model.expense.computeSummary
import me.undistracted.model.expense.dailyTotals
import me.undistracted.model.expense.exampleCSV
import me.undistracted.model.expense.inCurrency
import me.undistracted.model.expense.monthlyTotals
import me.undistracted.model.expense.nearLimit
import me.undistracted.model.expense.readCSV
import me.undistracted.model.expense.startOf
import me.undistracted.model.expense.toCSV
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.widgets.core.Bindings

private const val TYPE = "expense"

/** One expense widget's list, as the picker names it. */
data class ListName(val id: String, val count: Int)

/** The expenses of one day that the search and the category let through. */
data class Day(val date: LocalDate?, val total: Double?, val items: List<Expense>)

/** One point of the chart: the first moment of a day or of a month. */
data class Point(val at: Long, val value: Double)

/** What was just taken out and can be put back. [all] after "delete all". */
data class Deleted(val items: List<Expense>, val all: Boolean, val number: Int)

data class ExpenseState(
    val loading: Boolean = true,
    val lists: List<ListName> = emptyList(),
    val list: String = TYPE,
    val all: List<Expense> = emptyList(),
    val currency: String = "USD",
    val weekStartsOn: String = "monday",
    /** The stored "Track by". */
    val timeRange: String = "week",
    /** "week", "month" and "year" to the budget as it is stored. */
    val budgets: Map<String, String> = emptyMap(),
    val dateFormat: String = "gregorian",
    val now: Long = 0,
    val zone: ZoneId = ZoneId.of("UTC"),
    val query: String = "",
    val category: String? = null,
    /** The period looked at, when another one than [timeRange] was tapped. */
    val view: String? = null,
    val deleted: Deleted? = null,
    @StringRes val error: Int? = null,
    /** What was read from a file and waits for a yes. */
    val replace: List<Expense>? = null,
) {
    val range: String get() = view ?: timeRange

    val today: LocalDate get() = day(now)

    val tooMany: Boolean get() = nearLimit(all.size)

    val shown: List<Expense> by lazy {
        val q = query.trim().lowercase()
        all.filter { e ->
            (category == null || e.category == category) &&
                (q.isEmpty() || "${categoryInfo(e.category).label} ${e.note.orEmpty()}".lowercase().contains(q))
        }
    }

    /** By day, in the order of the list. */
    val days: List<Day> by lazy {
        shown.groupBy { e -> e.createdAt?.let(::day) }.map { (date, items) -> Day(date, inCurrency(items, currency).takeIf { it.isNotEmpty() }?.let(::sum), items) }
    }

    /** What the card adds up: every category. */
    val total: Double get() = computeSummary(all, range, weekStartsOn, currency, now, zone).total

    val budget: Double? get() = budgets[range]?.toDoubleOrNull()?.takeIf { it > 0 }

    private val period: Pair<Long, Long> by lazy {
        val start = startOf(range, weekStartsOn, now, zone)
        val first = Instant.ofEpochMilli(start).atZone(zone)
        val next = when (range) {
            "month" -> first.plusMonths(1)
            "year" -> first.plusYears(1)
            else -> first.plusWeeks(1)
        }
        start to next.toInstant().toEpochMilli() - 1
    }

    /** The expenses of the period in the picked category, which the chart draws. */
    private val charted: List<Expense> by lazy {
        inCurrency(all.filter { category == null || it.category == category }, currency)
            .filter { e -> e.createdAt?.let { it >= period.first && it <= period.second } == true }
    }

    val chartTotal: Double get() = sum(charted)

    val points: List<Point> by lazy {
        val (start, end) = period
        if (range == "year") {
            monthlyTotals(charted, start, end, zone).map { Point(it.date, it.value) }
        } else {
            dailyTotals(charted, start, end, zone).map { Point(it.date, it.value) }
        }
    }

    private fun day(ms: Long): LocalDate = Instant.ofEpochMilli(ms).atZone(zone).toLocalDate()

    private fun sum(items: List<Expense>) = items.sumOf { it.amount ?: 0.0 }
}

sealed interface ExpenseAct {
    data object Back : ExpenseAct
    data object Add : ExpenseAct
    data class Edit(val id: String) : ExpenseAct
    data class Delete(val id: String) : ExpenseAct
    data object DeleteAll : ExpenseAct
    data object Undo : ExpenseAct
    data object UndoGone : ExpenseAct
    data class Query(val text: String) : ExpenseAct
    data class Category(val id: String?) : ExpenseAct
    data class Range(val range: String) : ExpenseAct
    data class Pick(val list: String) : ExpenseAct
    data object OpenSettings : ExpenseAct
    /** One setting of the widget: "currency", "timeRange" or a budget. */
    data class Setting(val field: String, val value: String) : ExpenseAct
    data object Import : ExpenseAct
    data object Export : ExpenseAct
    data object Example : ExpenseAct
    data class Read(val text: String) : ExpenseAct
    data class Failed(@StringRes val words: Int) : ExpenseAct
    data object Replace : ExpenseAct
    data object KeepMine : ExpenseAct
    data object Refresh : ExpenseAct
}

/** The list used when no widget says which one. */
internal suspend fun defaultList(ws: Workspace): String {
    val ids = Bindings.instances(ws, TYPE)
    return if (TYPE in ids || ids.isEmpty()) TYPE else ids.first()
}

/** The lists there are, each with how many expenses it holds. */
private fun lists(ws: Workspace): Flow<List<ListName>> =
    combine(ws.regs.table("w/"), ws.regs.table("x/")) { _, x ->
        val counts = HashMap<String, Int>()
        for ((path, reg) in x) {
            if (path.endsWith("/${Merge.ORDER}") || !Merge.isLive(path, reg)) continue
            val id = Paths.decode(path.substringAfter('/').substringBefore('/'))
            counts[id] = (counts[id] ?: 0) + 1
        }
        val ids = Bindings.instances(ws, TYPE).toMutableList()
        // The first list has records before the computer made its widget.
        if (TYPE !in ids && (ids.isEmpty() || (TYPE in counts && Bindings.present(ws, TYPE, TYPE)))) ids.add(0, TYPE)
        ids.map { ListName(it, counts[it] ?: 0) }
    }.distinctUntilChanged()

/** What the screen has that is not stored with the records. */
private data class Ui(
    val deleted: Deleted? = null,
    val error: Int? = null,
    val replace: List<Expense>? = null,
    val tick: Int = 0,
)

private data class Picks(val list: String?, val query: String, val category: String?, val view: String?)

@OptIn(ExperimentalCoroutinesApi::class)
class ExpenseModel(
    private val saved: SavedStateHandle,
    workspaces: Flow<Workspace>,
    private val now: () -> Long,
    private val zone: () -> ZoneId,
) : ViewModel() {
    val workspace: StateFlow<Workspace?> = workspaces.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val ui = MutableStateFlow(Ui())

    private val picks = combine(
        saved.getStateFlow<String?>("list", null),
        saved.getStateFlow("query", ""),
        saved.getStateFlow<String?>("category", null),
        saved.getStateFlow<String?>("view", null),
        ::Picks,
    )

    private val records: Flow<ExpenseState> = workspace.filterNotNull().flatMapLatest { ws ->
        combine(lists(ws), saved.getStateFlow<String?>("list", null)) { lists, picked ->
            val id = lists.firstOrNull { it.id == picked }?.id
                ?: lists.firstOrNull { it.id == TYPE }?.id
                ?: lists.first().id
            lists to id
        }.flatMapLatest { (lists, id) ->
            combine(
                ws.expenses.of(id).all,
                ws.settings.widget(id),
                ws.settings.app("dateFormat") { it.text("gregorian") },
            ) { all, settings, dateFormat ->
                ExpenseState(
                    loading = false,
                    lists = lists,
                    list = id,
                    all = all,
                    currency = settings["currency"].text("USD"),
                    weekStartsOn = settings["weekStartsOn"].text("monday"),
                    timeRange = settings["timeRange"].text("week"),
                    budgets = RANGE_CONFIG.mapValues { settings[it.value.budgetKey].text("") },
                    dateFormat = dateFormat,
                )
            }
        }
    }

    val state: StateFlow<ExpenseState> = combine(records, picks, ui) { records, picks, ui ->
        records.copy(
            query = picks.query,
            category = picks.category,
            view = picks.view,
            deleted = ui.deleted,
            error = ui.error,
            replace = ui.replace,
            now = now(),
            zone = zone(),
        )
    }.flowOn(Dispatchers.Default).stateIn(viewModelScope, SharingStarted.Eagerly, ExpenseState())

    fun act(act: ExpenseAct) {
        when (act) {
            is ExpenseAct.Query -> saved["query"] = act.text
            is ExpenseAct.Category -> saved["category"] = act.id
            is ExpenseAct.Range -> saved["view"] = act.range
            is ExpenseAct.Pick -> {
                saved["list"] = act.list
                saved["category"] = null
                ui.update { it.copy(deleted = null) }
            }
            is ExpenseAct.Delete -> run { list ->
                val gone = list.delete(act.id) ?: return@run
                offerUndo(listOf(gone), all = false)
            }
            ExpenseAct.DeleteAll -> run { list ->
                val gone = list.now()
                if (gone.isEmpty()) return@run
                list.clearAll()
                offerUndo(gone, all = true)
            }
            ExpenseAct.Undo -> {
                val deleted = ui.value.deleted ?: return
                ui.update { it.copy(deleted = null) }
                run { list ->
                    if (deleted.all) list.putAll(deleted.items, replacing = false) else list.restore(deleted.items.single())
                }
            }
            ExpenseAct.UndoGone -> ui.update { it.copy(deleted = null) }
            is ExpenseAct.Setting -> run {
                if (act.field == "timeRange") saved["view"] = null
                workspace.value?.settings?.setWidget(state.value.list, act.field, JsonPrimitive(act.value))
            }
            ExpenseAct.OpenSettings -> ui.update { it.copy(error = null) }
            is ExpenseAct.Read -> run { list -> read(list, act.text) }
            is ExpenseAct.Failed -> ui.update { it.copy(error = act.words) }
            ExpenseAct.Replace -> {
                val found = ui.value.replace ?: return
                ui.update { it.copy(replace = null, deleted = null) }
                run(R.string.expense_error_full) { list -> list.putAll(found, replacing = true) }
            }
            ExpenseAct.KeepMine -> ui.update { it.copy(replace = null) }
            ExpenseAct.Refresh -> ui.update { it.copy(tick = it.tick + 1) }
            // The page opens these: dialogs, file pickers and the way back.
            ExpenseAct.Back, ExpenseAct.Add, is ExpenseAct.Edit, ExpenseAct.Import, ExpenseAct.Export, ExpenseAct.Example -> Unit
        }
    }

    /** The file of the list, as the extension writes it. */
    suspend fun csv(): String {
        val loaded = loaded()
        return withContext(Dispatchers.Default) {
            toCSV(loaded.all.filter { it.createdAt != null }.map { it.merged(null) }, loaded.zone)
        }
    }

    suspend fun example(): String = loaded().let { exampleCSV(it.currency, it.now, it.zone) }

    private suspend fun loaded(): ExpenseState = state.first { !it.loading }

    private suspend fun read(list: ExpenseList, text: String) {
        val loaded = loaded()
        val read = withContext(Dispatchers.Default) {
            readCSV(text, loaded.currency, loaded.zone) { Random.nextInt(0x10000000, Int.MAX_VALUE).toString(36).take(6) }
        }
        val error = when (read.error) {
            "empty" -> R.string.expense_error_empty
            "columns" -> R.string.expense_error_columns
            "none" -> R.string.expense_error_none
            else -> null
        }
        ui.update { it.copy(error = error) }
        if (error != null) return
        val found = read.expenses.mapNotNull(Expense::read)
        if (list.now().isEmpty()) list.putAll(found, replacing = true) else ui.update { it.copy(replace = found) }
    }

    private fun offerUndo(items: List<Expense>, all: Boolean) =
        ui.update { it.copy(deleted = Deleted(items, all, (it.deleted?.number ?: it.tick) + 1), tick = it.tick + 1) }

    /** Work on the list in view. A failure is words on the page, never a closed app. */
    private fun run(failure: Int = R.string.expense_error_full, block: suspend (ExpenseList) -> Unit) {
        viewModelScope.launch {
            val loaded = loaded()
            val ws = workspace.filterNotNull().first()
            try {
                block(ws.expenses.of(loaded.list))
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                ui.update { it.copy(error = failure) }
            }
        }
    }
}

private fun JsonElement?.text(other: String): String =
    (this as? JsonPrimitive)?.takeIf { it.isString }?.content?.ifEmpty { null } ?: other
