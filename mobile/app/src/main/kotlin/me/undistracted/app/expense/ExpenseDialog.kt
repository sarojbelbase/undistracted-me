package me.undistracted.app.expense

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.expense.expenses
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmAmountField
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmChip
import me.undistracted.design.ui.UmDateMode
import me.undistracted.design.ui.UmDateTime
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSegmentedDateTime
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.expense.DEFAULT_CATEGORIES
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.MAX_NOTE_LENGTH
import me.undistracted.model.expense.newExpense
import me.undistracted.model.expense.parseAmount
import me.undistracted.model.shared.Shared
import me.undistracted.model.time.getCurrencySymbol

/** What the add and edit dialog starts from. [editing] is null when it adds. */
private class Opened(val list: String, val editing: Expense?, val currency: String, val dateFormat: String)

private fun newId(now: Long): String {
    val letters = "0123456789abcdefghijklmnopqrstuvwxyz"
    return "exp_${now}_" + (1..6).map { letters.random() }.joinToString("")
}

/** Add an expense to [list], or change the one [itemId] names. It saves by itself. */
@Composable
internal fun ExpenseDialog(ws: Workspace, list: String?, itemId: String?, close: () -> Unit) {
    val opened by produceState<Opened?>(null, ws, list, itemId) {
        val id = list ?: defaultList(ws)
        val editing = itemId?.let { wanted -> ws.expenses.of(id).now().firstOrNull { it.id == wanted } }
        if (itemId != null && editing == null) {
            close()
            return@produceState
        }
        val settings = ws.settings.widget(id).first()
        val currency = (settings["currency"] as? JsonPrimitive)?.content ?: "USD"
        val dateFormat = ws.settings.app("dateFormat") { (it as? JsonPrimitive)?.content ?: "gregorian" }.first()
        value = Opened(id, editing, currency, dateFormat)
    }
    opened?.let { Form(ws, it, close) }
}

@Composable
private fun Form(ws: Workspace, opened: Opened, close: () -> Unit) {
    val graph = LocalContext.current.graph
    val scope = rememberCoroutineScope()
    val zone = ZoneId.systemDefault()
    val today = Instant.ofEpochMilli(graph.now()).atZone(zone).toLocalDate()
    val editing = opened.editing

    val firstAmount = remember { editing?.amount?.takeIf { it.isFinite() }?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() }.orEmpty() }
    val firstCategory = editing?.category ?: "food"
    val firstNote = editing?.note.orEmpty()
    val firstDate = rememberSaveable {
        (editing?.createdAt?.let { Instant.ofEpochMilli(it).atZone(zone).toLocalDate() } ?: today).toString()
    }

    var amount by rememberSaveable { mutableStateOf(firstAmount) }
    var category by rememberSaveable { mutableStateOf(firstCategory) }
    var note by rememberSaveable { mutableStateOf(firstNote) }
    var date by rememberSaveable { mutableStateOf(firstDate) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

    val value = parseAmount(amount)
    val future = LocalDate.parse(date) > today
    val valid = value != null && !future

    fun save() {
        if (!valid || busy) return
        busy = true
        failed = false
        val typed = value!!.toDouble()
        // Outlives the dialog, so a save is never cut in half.
        val done = graph.scope.async {
            val list = ws.expenses.of(opened.list)
            if (editing != null) {
                list.update(
                    editing.id,
                    amount = typed.takeIf { amount != firstAmount },
                    category = category,
                    note = note,
                    date = date.takeIf { it != firstDate },
                    zone = zone,
                )
            } else {
                val now = graph.now()
                newExpense(typed, opened.currency, category, note, date.takeIf { LocalDate.parse(it) != today }, now, zone) { newId(now) }
                    ?.let { list.add(it) }
            }
        }
        scope.launch {
            try {
                done.await()
                close()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                busy = false
                failed = true
            }
        }
    }

    val adding = editing == null
    val title = stringResource(if (adding) R.string.expense_add else R.string.expense_edit)
    val amountName = stringResource(R.string.expense_amount)
    val categoryName = stringResource(R.string.expense_category)
    val dateName = stringResource(R.string.expense_date)
    val noteName = stringResource(R.string.expense_note)
    val notePlaceholder = stringResource(R.string.expense_note_placeholder)
    val error = when {
        failed -> stringResource(R.string.expense_error_full)
        future -> stringResource(R.string.expense_future)
        else -> null
    }
    UmStepDialog(
        title = title,
        subtitle = stringResource(if (adding) R.string.expense_add_hint else R.string.expense_edit_hint),
        icon = UmIcons.CashStack,
        submit = if (adding) title else stringResource(R.string.expense_edit_submit),
        onSubmit = ::save,
        onClose = close,
        busy = busy,
        dirty = amount != firstAmount || category != firstCategory || note != firstNote || date != firstDate,
        error = error,
        steps = listOf(
            UmStep(title, valid = valid) {
                UmAmountField(
                    amount,
                    { amount = it },
                    amountName,
                    currency = getCurrencySymbol(editing?.currency ?: opened.currency),
                    imeAction = ImeAction.Done,
                )
                UmSection(categoryName) {
                    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        DEFAULT_CATEGORIES.forEach {
                            UmChip(it.label, selected = category == it.id, icon = categoryIcon(it.id), onClick = { category = it.id })
                        }
                    }
                }
                UmSegmentedDateTime(
                    UmDateTime(date = LocalDate.parse(date)),
                    { picked -> picked.date?.let { date = it.toString() } },
                    dateName,
                    today,
                    mode = UmDateMode.Date,
                    dateFormat = opened.dateFormat,
                )
                UmField(note, { note = it.take(MAX_NOTE_LENGTH) }, noteName, placeholder = notePlaceholder)
            },
        ),
    )
}

/** The currencies as the extension lists them: the one in use, the common ones, then the rest. */
@Composable
private fun currencyOptions(current: String): List<UmOption<String>> = remember(current) {
    val known = Shared.currencies.items.associateBy { it.code }
    (listOf(current, "USD", "NPR", "INR", "EUR", "GBP") + known.keys).distinct()
        .map { code -> UmOption(code, known[code]?.let { "$code · ${it.name}" } ?: code) }
}

/** The settings of a list and its file. Everything saves as it is changed. */
@Composable
internal fun ExpenseSettingsDialog(state: ExpenseState, act: (ExpenseAct) -> Unit, close: () -> Unit, start: Int = 0) {
    val settings = stringResource(R.string.expense_settings_step)
    val data = stringResource(R.string.expense_data)
    val currency = stringResource(R.string.expense_currency)
    val currencyHint = stringResource(R.string.expense_currency_hint)
    val track = stringResource(R.string.expense_track)
    val periods = listOf(
        UmOption("week", stringResource(R.string.expense_week)),
        UmOption("month", stringResource(R.string.expense_month)),
        UmOption("year", stringResource(R.string.expense_year)),
    )
    val key = when (state.timeRange) {
        "month" -> "monthBudget"
        "year" -> "yearBudget"
        else -> "weekBudget"
    }
    val budgetName = stringResource(
        when (state.timeRange) {
            "month" -> R.string.expense_budget_month
            "year" -> R.string.expense_budget_year
            else -> R.string.expense_budget_week
        },
    )
    val budgetHint = stringResource(R.string.expense_budget_hint)
    val noLimit = stringResource(R.string.expense_budget_placeholder)
    val options = currencyOptions(state.currency)
    val stored = state.budgets[state.timeRange].orEmpty()
    // The field keeps what is typed: "12," is on the way to an amount.
    var budget by rememberSaveable(state.list, state.timeRange) { mutableStateOf(stored) }

    val import = stringResource(R.string.expense_import)
    val export = stringResource(R.string.expense_export)
    val example = stringResource(R.string.expense_example)
    val clear = stringResource(R.string.expense_clear)

    UmStepDialog(
        title = stringResource(R.string.expense_settings),
        icon = UmIcons.WalletFill,
        onClose = close,
        error = state.error?.let { stringResource(it) },
        start = start,
        steps = listOf(
            UmStep(settings) {
                UmSection(currency) {
                    UmSelect(options, state.currency, { act(ExpenseAct.Setting("currency", it)) }, currency)
                    Hint(currencyHint)
                }
                UmSection(track) {
                    UmSegmented(periods, state.timeRange, { act(ExpenseAct.Setting("timeRange", it)) }, track)
                }
                UmSection(budgetName) {
                    UmField(
                        budget,
                        {
                            budget = it
                            act(ExpenseAct.Setting(key, parseAmount(it)?.stripTrailingZeros()?.toPlainString().orEmpty()))
                        },
                        budgetName,
                        placeholder = noLimit,
                        showLabel = false,
                        prefix = getCurrencySymbol(state.currency),
                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                            keyboardType = androidx.compose.ui.text.input.KeyboardType.Decimal,
                        ),
                    )
                    Hint(budgetHint)
                }
            },
            UmStep(data) {
                FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                    UmButton(import, { act(ExpenseAct.Import) })
                    UmButton(export, { act(ExpenseAct.Export) }, enabled = state.all.isNotEmpty())
                }
                UmButton(example, { act(ExpenseAct.Example) }, Modifier.align(Alignment.CenterHorizontally), kind = UmButtonKind.Ghost)
                UmButton(
                    clear,
                    {
                        act(ExpenseAct.DeleteAll)
                        close()
                    },
                    Modifier.align(Alignment.CenterHorizontally),
                    kind = UmButtonKind.Danger,
                    icon = UmIcons.Trash3Fill,
                    enabled = state.all.isNotEmpty(),
                )
            },
        ),
    )
}

@Composable
private fun Hint(text: String) = BasicText(text, style = UmTheme.type.caption)

/** An import takes the place of what is there only after a yes. */
@Composable
internal fun ExpenseReplaceDialog(saved: Int, found: Int, act: (ExpenseAct) -> Unit) {
    val title = stringResource(R.string.expense_replace_title)
    val warning = if (saved == 1) {
        stringResource(R.string.expense_replace_one)
    } else {
        stringResource(R.string.expense_replace_all, saved)
    }
    UmStepDialog(
        title = title,
        subtitle = stringResource(R.string.expense_replace_count, saved, found),
        icon = UmIcons.WalletFill,
        submit = stringResource(R.string.expense_replace),
        onSubmit = { act(ExpenseAct.Replace) },
        onClose = { act(ExpenseAct.KeepMine) },
        danger = true,
        steps = listOf(UmStep(title) { BasicText(warning, style = UmTheme.type.body) }),
    )
}
