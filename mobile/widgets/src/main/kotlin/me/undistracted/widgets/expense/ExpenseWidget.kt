package me.undistracted.widgets.expense

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.expense.expenses
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.expense.RANGE_CONFIG
import me.undistracted.model.expense.categoryInfo
import me.undistracted.model.expense.computeSummary
import me.undistracted.model.expense.startOf
import me.undistracted.model.time.formatAmount
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** One recent expense. [short] is [amount] for little room. */
@Serializable
data class ExpenseRow(val id: String, val title: String, val amount: String, val short: String, val day: String)

/** An amount as it is shown, in full and for little room. */
@Serializable
data class Money(val full: String, val short: String)

/**
 * [total] is what was spent in the [range] "week", "month" or "year". [budget], [left] and
 * [percent] are `null` without a budget. [empty] when nothing was ever saved.
 */
@Serializable
data class ExpenseData(
    val range: String,
    val total: Money,
    val budget: Money? = null,
    val left: Money? = null,
    val percent: Int? = null,
    val over: Boolean = false,
    val rows: List<ExpenseRow> = emptyList(),
    val empty: Boolean = false,
)

private const val HIDDEN = "••••"

private val DAY = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH)

/** "$ 1.2K", for where the whole amount does not fit. */
private fun shortAmount(amount: Double, currency: String): String {
    val (unit, letter) = listOf(1e9 to "B", 1e6 to "M", 1e3 to "K").firstOrNull { abs(amount) >= it.first }
        ?: return formatAmount(amount.roundToInt().toDouble(), currency)
    // Cut, never rounded up: 999,999 is not "1000K".
    val tenths = floor(abs(amount) / unit * 10) / 10
    return formatAmount(if (amount < 0) -tenths else tenths, currency) + letter
}

private fun money(amount: Double, currency: String, hidden: Boolean) =
    if (hidden) Money(HIDDEN, HIDDEN) else Money(formatAmount(amount, currency), shortAmount(amount, currency))

object ExpenseWidget : WidgetSpec<ExpenseData> {
    override val type = "expense"
    override val panel = ExpensePanel
    override val sharesList = true
    override val serializer = ExpenseData.serializer()
    override val hideLabel = R.string.w_expense_hide

    private class Choices(val currency: String, val weekStartsOn: String, val range: String, val budget: Double?)

    private suspend fun choices(ws: Workspace, key: WidgetKey): Choices {
        val settings = ws.settings.widget(key.instanceId).first()
        fun text(field: String, other: String) =
            (settings[field] as? JsonPrimitive)?.content?.ifEmpty { null } ?: other
        val range = text("timeRange", "week").takeIf { it in RANGE_CONFIG } ?: "week"
        val budget = text(RANGE_CONFIG.getValue(range).budgetKey, "").toDoubleOrNull()?.takeIf { it > 0 }
        return Choices(text("currency", "USD"), text("weekStartsOn", "monday"), range, budget)
    }

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): ExpenseData {
        val c = choices(ws, key)
        val all = ws.expenses.of(key.instanceId).now()
        val hidden = key.local["hide"] == JsonPrimitive(true)
        val total = computeSummary(all, c.range, c.weekStartsOn, c.currency, now, zone).total
        return ExpenseData(
            range = c.range,
            total = money(total, c.currency, hidden),
            budget = c.budget?.let { money(it, c.currency, hidden) },
            left = c.budget?.let { money(it - total, c.currency, hidden) },
            percent = c.budget?.let { (total / it * 100).roundToInt() },
            over = c.budget != null && total > c.budget,
            rows = all.take(WIDGET_ROWS).map { e ->
                val amount = money(e.value, e.currency?.ifEmpty { null } ?: c.currency, hidden)
                ExpenseRow(
                    id = e.id,
                    title = e.note?.ifEmpty { null } ?: categoryInfo(e.category).label,
                    amount = amount.full,
                    short = amount.short,
                    day = e.createdAt?.let { Instant.ofEpochMilli(it).atZone(zone).format(DAY) }.orEmpty(),
                )
            },
            empty = all.isEmpty(),
        )
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.expenses.of(key.instanceId).all.map {}

    /** The start of the next week, month or year, when the total starts again. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long {
        val c = choices(ws, key)
        val start = Instant.ofEpochMilli(startOf(c.range, c.weekStartsOn, now, zone)).atZone(zone).toLocalDate()
        val next = when (c.range) {
            "month" -> start.plusMonths(1)
            "year" -> start.plusYears(1)
            else -> start.plusWeeks(1)
        }
        return next.atStartOfDay(zone).toInstant().toEpochMilli()
    }

    override fun samples(): Map<String, ExpenseData> {
        fun row(i: Int, title: String, amount: String, day: String) = ExpenseRow("exp_$i", title, amount, amount, day)
        val rows = listOf(
            "Coffee beans" to "12.5", "Groceries" to "46", "Bus pass" to "20", "Lunch with the team" to "18.75",
            "Internet" to "25", "Movie night" to "14", "Pharmacy" to "9.5", "Notebook" to "4",
            "Vegetables" to "11", "Phone top up" to "10", "Birthday gift" to "30", "Taxi home" to "8",
        ).mapIndexed { i, (title, amount) -> row(i, title, "$\u00A0$amount", if (i < 4) "Jan 1" else "Dec ${31 - i / 2}") }
        fun m(full: String, short: String = full) = Money(full, short)
        return linkedMapOf(
            "full" to ExpenseData(
                "week", m("$\u00A0208.75", "$\u00A0209"), m("$\u00A0400"), m("$\u00A0191.25", "$\u00A0191"), 52, rows = rows,
            ),
            "empty" to ExpenseData("week", m("$\u00A00"), empty = true),
            // Over the budget, nine digits and a long sign.
            "over" to ExpenseData(
                "month", m("KSh\u00A0123,456,789", "KSh\u00A0123.4M"), m("KSh\u00A0100,000,000", "KSh\u00A0100M"),
                m("KSh\u00A0-23,456,789", "KSh\u00A0-23.4M"), 123, over = true,
                rows = listOf(
                    ExpenseRow(
                        "exp_a", "A new roof for the house with the long red tiles from the hill",
                        "KSh\u00A0120,000,000", "KSh\u00A0120M", "Jan 1",
                    ),
                    row(1, "किराना सामान", "KSh\u00A03,456,789", "Jan 1"),
                ),
            ),
        )
    }

    @Composable
    override fun Face(data: ExpenseData, box: FaceBox, theme: WidgetTheme) = ExpenseFace(data, box, theme)
}

class ExpenseGlance : UmGlanceWidget(ExpenseWidget)

class ExpenseReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ExpenseGlance()
}
