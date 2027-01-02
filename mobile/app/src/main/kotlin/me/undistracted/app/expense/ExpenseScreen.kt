package me.undistracted.app.expense

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.UmType
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmPoint
import me.undistracted.design.ui.UmProgress
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmSparkline
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.design.umCard
import me.undistracted.model.expense.DEFAULT_CATEGORIES
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.categoryInfo
import me.undistracted.model.time.formatAmount
import me.undistracted.design.R as DesignR

/** The icons of useExpenses.js. */
internal fun categoryIcon(id: String?): Int = when (categoryInfo(id).id) {
    "bills" -> UmIcons.LightningChargeFill
    "rent" -> UmIcons.HouseFill
    "groceries" -> UmIcons.CartFill
    "health" -> UmIcons.HeartPulseFill
    "food" -> UmIcons.CupFill
    "shopping" -> UmIcons.BagFill
    "tech" -> UmIcons.LaptopFill
    "gifts" -> UmIcons.GiftFill
    "transport" -> UmIcons.CarFrontFill
    "travel" -> UmIcons.AirplaneFill
    "work" -> UmIcons.BriefcaseFill
    "insurance" -> UmIcons.ShieldFill
    "entertainment" -> UmIcons.Film
    else -> UmIcons.GridFill
}

private val DAY = DateTimeFormatter.ofPattern("EEE, MMM d", Locale.ENGLISH)
private val DAY_AND_YEAR = DateTimeFormatter.ofPattern("EEE, MMM d, uuuu", Locale.ENGLISH)
private val MONTH = DateTimeFormatter.ofPattern("MMM", Locale.ENGLISH)

/** From this width the card has its own column beside the list. */
private val TWO_COLUMNS = 600.dp

private val SIDE = 16.dp

/** "Today", "Yesterday" or "Mon, Jan 4". */
@Composable
internal fun dayName(date: LocalDate, today: LocalDate): String = when (date) {
    today -> stringResource(R.string.expense_today)
    today.minusDays(1) -> stringResource(R.string.expense_yesterday)
    else -> date.format(if (date.year == today.year) DAY else DAY_AND_YEAR)
}

@Composable
internal fun ExpenseScreen(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().padding(top = 12.dp)) {
            // The lists keep their own sides, so the shadow of the card is not cut at an edge.
            Box(Modifier.padding(horizontal = SIDE)) { Header(state, act) }
            if (!state.loading) Body(state, act)
        }
        state.error?.let { error ->
            UmNotice(
                stringResource(error),
                Modifier.align(Alignment.TopCenter).padding(start = SIDE, end = SIDE, top = 64.dp)
                    .background(UmTheme.colors.pageBg),
                UmTone.Danger,
            ) {
                UmButton(stringResource(R.string.expense_error_ok), { act(ExpenseAct.ErrorSeen) }, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
            }
        }
        state.deleted?.let {
            val words = if (it.all) R.string.expense_cleared else R.string.expense_deleted
            UmUndoBar(
                stringResource(words),
                { act(ExpenseAct.Undo) },
                { act(ExpenseAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = it.number,
            )
        }
    }
}

@Composable
private fun Header(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), { act(ExpenseAct.Back) })
        Text(
            stringResource(R.string.expense_title),
            UmTheme.type.heading.copy(fontSize = 22.sp),
            Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
        )
        if (!state.loading) {
            UmIconButton(R.drawable.ic_gear_fill, stringResource(R.string.expense_settings), { act(ExpenseAct.OpenSettings) })
            UmIconButton(UmIcons.PlusLg, stringResource(R.string.expense_add), { act(ExpenseAct.Add) }, accent = true)
        }
    }
}

@Composable
private fun Body(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (state.all.isEmpty()) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = SIDE), Arrangement.Center, Alignment.CenterHorizontally) {
                ListPicker(state, act)
                UmEmpty(
                    stringResource(R.string.expense_empty),
                    text = stringResource(R.string.expense_empty_text),
                    icon = UmIcons.WalletFill,
                ) {
                    UmButton(stringResource(R.string.expense_add), { act(ExpenseAct.Add) }, kind = UmButtonKind.Primary, size = UmButtonSize.Sm)
                }
            }
        } else if (maxWidth >= TWO_COLUMNS) {
            Row(Modifier.fillMaxSize()) {
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = SIDE, end = SIDE / 2, bottom = 80.dp),
                    Arrangement.spacedBy(12.dp),
                ) {
                    Summary(state, act)
                }
                LazyColumn(Modifier.weight(1f).fillMaxSize(), contentPadding = PaddingValues(start = SIDE / 2, end = SIDE)) { entries(state, act) }
            }
        } else {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = SIDE)) {
                item { Column(Modifier.padding(bottom = 12.dp), Arrangement.spacedBy(12.dp)) { Summary(state, act) } }
                entries(state, act)
            }
        }
    }
}

@Composable
private fun ListPicker(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    if (state.lists.size < 2) return
    val options = state.lists.map { UmOption(it.id, pluralStringResource(R.plurals.expense_list_name, it.count, it.count)) }
    UmSelect(options, state.list, { act(ExpenseAct.Pick(it)) }, stringResource(R.string.expense_list))
}

@Composable
private fun Summary(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    ListPicker(state, act)
    if (state.tooMany) {
        UmNotice(stringResource(R.string.expense_near_limit, state.all.size), tone = UmTone.Warn) {
            UmButton(stringResource(R.string.expense_export_short), { act(ExpenseAct.Export) }, size = UmButtonSize.Sm)
        }
    }
    Card(state, act)
}

@Composable
private fun Card(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    val colors = UmTheme.colors
    val periods = listOf(
        UmOption("week", stringResource(R.string.expense_week)),
        UmOption("month", stringResource(R.string.expense_month)),
        UmOption("year", stringResource(R.string.expense_year)),
    )
    Column(Modifier.fillMaxWidth().umCard("expense summary").padding(16.dp), Arrangement.spacedBy(8.dp)) {
        UmSegmented(periods, state.range, { act(ExpenseAct.Range(it)) }, stringResource(R.string.expense_track))
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                formatAmount(state.total, state.currency),
                UmTheme.type.body.copy(
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = (-0.04).em,
                    fontFeatureSettings = UmType.TABULAR,
                ),
            )
            val period = when (state.range) {
                "month" -> R.string.expense_period_month
                "year" -> R.string.expense_period_year
                else -> R.string.expense_period_week
            }
            Text(stringResource(period), UmTheme.type.caption)
        }
        state.budget?.let { budget ->
            val used = (state.total / budget * 100).toInt()
            val left = budget - state.total
            UmProgress((state.total / budget).toFloat(), stringResource(R.string.expense_budget_used, used))
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                Text(
                    stringResource(R.string.expense_budget_of, formatAmount(budget, state.currency)),
                    UmTheme.type.rowTitle,
                    Modifier.weight(1f),
                )
                Text(
                    stringResource(R.string.expense_left, formatAmount(left, state.currency)),
                    UmTheme.type.rowTitle.copy(color = if (left < 0) colors.danger else colors.ink1),
                )
            }
        }
        val names = state.points.map {
            val date = java.time.Instant.ofEpochMilli(it.at).atZone(state.zone).toLocalDate()
            date.format(if (state.range == "year") MONTH else DAY)
        }
        UmSparkline(
            state.points.mapIndexed { i, point -> UmPoint(names[i], point.value.toFloat(), formatAmount(point.value, state.currency)) },
            stringResource(R.string.expense_chart),
        )
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            Text(names.firstOrNull().orEmpty(), UmTheme.type.rowMeta)
            Text(names.lastOrNull().orEmpty(), UmTheme.type.rowMeta)
        }
        state.category?.let {
            Text(
                stringResource(R.string.expense_on_category, formatAmount(state.chartTotal, state.currency), categoryInfo(it).label),
                UmTheme.type.caption.copy(color = colors.ink2),
                Modifier.align(Alignment.CenterHorizontally),
            )
        }
    }
}

private fun LazyListScope.entries(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    item {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            UmSearchField(state.query, { act(ExpenseAct.Query(it)) }, label = stringResource(R.string.expense_search))
            CategoryPicker(state, act)
        }
    }
    if (state.shown.isEmpty()) {
        item { Nothing(state, act) }
    }
    state.days.forEach { day ->
        item(key = "day ${day.date}") { DayHeader(day, state) }
        items(day.items, key = { it.id }) { Entry(it, act) }
    }
    // Room for the undo bar under the last row.
    item { Spacer(Modifier.height(88.dp)) }
}

@Composable
private fun CategoryPicker(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    val counts = remember(state.all) { state.all.groupingBy { it.category }.eachCount() }
    val options = listOf(UmOption<String?>(null, stringResource(R.string.expense_with_count, stringResource(R.string.expense_all), state.all.size))) +
        DEFAULT_CATEGORIES.map { UmOption<String?>(it.id, stringResource(R.string.expense_with_count, it.label, counts[it.id] ?: 0)) }
    UmSelect(options, state.category, { act(ExpenseAct.Category(it)) }, stringResource(R.string.expense_category))
}

@Composable
private fun Nothing(state: ExpenseState, act: (ExpenseAct) -> Unit) {
    val category = state.category
    if (state.query.isNotBlank() || category == null) {
        UmEmpty(stringResource(R.string.expense_search_none, state.query.trim())) {
            UmButton(stringResource(R.string.expense_search_clear), { act(ExpenseAct.Query("")) }, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
        }
    } else {
        UmEmpty(
            stringResource(R.string.expense_category_none, categoryInfo(category).label),
            text = stringResource(R.string.expense_category_none_text),
            icon = UmIcons.WalletFill,
        )
    }
}

@Composable
private fun DayHeader(day: Day, state: ExpenseState) {
    val colors = UmTheme.colors
    Column {
        Row(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 4.dp).semantics(mergeDescendants = true) { heading() }) {
            Text(day.date?.let { dayName(it, state.today) }.orEmpty(), UmTheme.type.label, Modifier.weight(1f))
            // A day with other currencies only has nothing to add up.
            day.total?.let {
                Text(formatAmount(it, state.currency), UmTheme.type.label.copy(color = colors.ink2, fontFeatureSettings = UmType.TABULAR))
            }
        }
        UmDivider(seed = "day ${day.date}")
    }
}

/** A tap edits. A hold and the button on the right open the same two options. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Entry(expense: Expense, act: (ExpenseAct) -> Unit) {
    val colors = UmTheme.colors
    var menu by remember { mutableStateOf(false) }
    val label = categoryInfo(expense.category).label
    val amount = formatAmount(expense.value, expense.currency.orEmpty())
    val edit = stringResource(R.string.expense_menu_edit)
    val remove = stringResource(R.string.expense_menu_remove)
    val options = stringResource(R.string.expense_options, label, amount)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier
                .weight(1f)
                .combinedClickable(onClickLabel = edit, onLongClick = { menu = true }) { act(ExpenseAct.Edit(expense.id)) }
                .semantics {
                    customActions = listOf(
                        CustomAccessibilityAction(edit) {
                            act(ExpenseAct.Edit(expense.id))
                            true
                        },
                        CustomAccessibilityAction(remove) {
                            act(ExpenseAct.Delete(expense.id))
                            true
                        },
                    )
                }
                .padding(vertical = 10.dp),
            Arrangement.spacedBy(12.dp),
            Alignment.CenterVertically,
        ) {
            Box(Modifier.size(32.dp).background(colors.accent.copy(alpha = 0.12f), CircleShape), Alignment.Center) {
                Icon(painterResource(categoryIcon(expense.category)), null, Modifier.size(14.dp), tint = colors.accent)
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                Text(label, UmTheme.type.rowTitle.copy(fontSize = 13.sp))
                expense.note?.let { Text(it, UmTheme.type.rowMeta) }
            }
            Text(amount, UmTheme.type.rowTitle.copy(fontSize = 13.sp, fontWeight = FontWeight.Bold, fontFeatureSettings = UmType.TABULAR))
        }
        Box {
            UmIconButton(R.drawable.ic_expense_more, options, { menu = true })
            DropdownMenu(menu, { menu = false }, containerColor = colors.modalBg) {
                DropdownMenuItem(
                    text = { Text(edit, UmTheme.type.body) },
                    leadingIcon = { Icon(painterResource(UmIcons.PencilFill), null, Modifier.size(14.dp), tint = colors.ink3) },
                    onClick = {
                        menu = false
                        act(ExpenseAct.Edit(expense.id))
                    },
                )
                DropdownMenuItem(
                    text = { Text(remove, UmTheme.type.body.copy(color = colors.danger)) },
                    leadingIcon = { Icon(painterResource(UmIcons.Trash3Fill), null, Modifier.size(14.dp), tint = colors.danger) },
                    onClick = {
                        menu = false
                        act(ExpenseAct.Delete(expense.id))
                    },
                )
            }
        }
    }
}

@Composable
private fun Text(text: String, style: TextStyle, modifier: Modifier = Modifier) {
    BasicText(text, modifier, style)
}
