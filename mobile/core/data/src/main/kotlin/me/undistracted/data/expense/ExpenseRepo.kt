package me.undistracted.data.expense

import java.time.ZoneId
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.expense.Expense
import me.undistracted.sync.Paths

/**
 * The expenses of each expense widget (`x/<widgetId>`), newest first. Nothing is ever dropped: the
 * extension keeps 500 at most, the phone keeps every one it has. Make one with [Workspace.expenses].
 */
class ExpenseRepo(private val ws: Workspace) {
    private val lists = ConcurrentHashMap<String, ExpenseList>()

    /** The list of one widget. The same list is given for the same widget, so an undo keeps its place. */
    fun of(widgetId: String): ExpenseList = lists.getOrPut(widgetId) { ExpenseList(ws, widgetId) }
}

/** The expenses of one widget. The rules are those of app/widgets/expense/useExpenses.js. */
class ExpenseList internal constructor(private val ws: Workspace, val widgetId: String) {
    private val at = Paths.of("x", widgetId)
    private val items = ListRepo(ws, at, ExpenseCodec, newestFirst = true)

    /** The expenses in the order the widget shows them. */
    val all: Flow<List<Expense>> = items.all.distinctUntilChanged()

    suspend fun now(): List<Expense> = items.now()

    /**
     * Adds [expense] and keeps the list newest first by day, so an expense dated earlier goes below
     * the ones after it. The order is stored when it changes.
     */
    suspend fun add(expense: Expense) {
        val before = items.now().filter { it.id != expense.id }
        items.save(expense)
        settle((listOf(expense) + before).sortedByDescending { it.createdAt ?: Long.MIN_VALUE }.map { it.id })
    }

    /**
     * Changes the given fields of the expense [id]. Nothing is written when nothing changes. The
     * place stays, unless the day changed: then the list is newest first again.
     */
    suspend fun update(
        id: String,
        amount: Double? = null,
        category: String? = null,
        note: String? = null,
        date: String? = null,
        zone: ZoneId,
    ) {
        val current = items.now()
        val existing = current.firstOrNull { it.id == id } ?: return
        val next = existing.edited(amount, category, note, date, zone) ?: return
        if (next == existing) return
        items.save(next)
        if (next.createdAt != existing.createdAt) {
            val ids = current.map { if (it.id == id) next else it }.sortedByDescending { it.createdAt ?: Long.MIN_VALUE }.map { it.id }
            settle(ids)
        }
    }

    /** Takes the expense [id] out. The one that was there, for an undo, or `null`. */
    suspend fun delete(id: String): Expense? = items.remove(id)

    /** Puts back an expense taken out by [delete], in its place. */
    suspend fun restore(expense: Expense) = items.restore(expense)

    /** Takes every expense out of the widget. */
    suspend fun clearAll() {
        val ids = items.now().map { it.id }
        if (ids.isEmpty()) return
        ws.edits.edit { for (id in ids) remove(Paths.of("x", widgetId, id)) }
    }

    /**
     * Writes [expenses] in one go, newest first. With [replacing] the ones there now are taken
     * out first, as after an import. Without it they stay, as when "delete all" is undone.
     */
    suspend fun putAll(expenses: List<Expense>, replacing: Boolean) {
        val before = items.now()
        val ids = expenses.mapTo(HashSet()) { it.id }
        val kept = if (replacing) emptyList() else before.filter { it.id !in ids }
        val order = (expenses + kept).sortedByDescending { it.createdAt ?: Long.MIN_VALUE }.map { it.id }
        ws.edits.edit {
            if (replacing) for (old in before) if (old.id !in ids) remove(Paths.of("x", widgetId, old.id))
            for (expense in expenses) {
                val path = Paths.of("x", widgetId, expense.id)
                put(path, expense.merged(get(path) as? JsonObject))
            }
            arrange(at, order)
        }
    }

    /** Stores the order [ids] when it is not the one shown. */
    private suspend fun settle(ids: List<String>) {
        if (ids == items.now().map { it.id }) return
        ws.edits.edit { arrange(at, ids) }
    }
}

private object ExpenseCodec : ItemCodec<Expense> {
    override fun read(json: JsonObject): Expense? = Expense.read(json)

    override fun write(item: Expense, old: JsonObject?): JsonObject = item.merged(old)

    override fun id(item: Expense): String = item.id
}

/** The expenses of this workspace, one list for each widget. */
val Workspace.expenses: ExpenseRepo get() = repo(ExpenseRepo::class) { ExpenseRepo(it) }
