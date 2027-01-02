package me.undistracted.app.subscriptions

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.format.DateTimeFormatter
import java.util.Locale
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.UmType
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.design.umCard
import me.undistracted.model.shared.Shared
import me.undistracted.model.subscriptions.Bill
import me.undistracted.model.subscriptions.billWords
import me.undistracted.model.subscriptions.colorFor
import me.undistracted.model.subscriptions.monthlyCost
import me.undistracted.model.time.formatMoney
import me.undistracted.design.R as DesignR

private val DAY = DateTimeFormatter.ofPattern("EEE, d MMM", Locale.ENGLISH)
private val DAY_AND_YEAR = DateTimeFormatter.ofPattern("EEE, d MMM uuuu", Locale.ENGLISH)

private val SIDE = 16.dp

@Composable
internal fun SubscriptionsScreen(state: SubscriptionsState, act: (SubscriptionsAct) -> Unit) {
    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize().padding(top = 12.dp)) {
            Box(Modifier.padding(horizontal = SIDE)) { Header(state, act) }
            if (state.failed) {
                UmNotice(stringResource(R.string.subscriptions_full), Modifier.padding(horizontal = SIDE), tone = UmTone.Warn)
            }
            if (!state.loading) Body(state, act)
        }
        state.removed?.let {
            UmUndoBar(
                stringResource(R.string.subscriptions_removed, it.item.name),
                { act(SubscriptionsAct.Undo) },
                { act(SubscriptionsAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = it.number,
            )
        }
    }
}

@Composable
private fun Header(state: SubscriptionsState, act: (SubscriptionsAct) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), { act(SubscriptionsAct.Back) })
        Text(
            stringResource(R.string.subscriptions_title),
            UmTheme.type.heading.copy(fontSize = 22.sp),
            Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
        )
        if (!state.loading) {
            UmIconButton(R.drawable.ic_gear_fill, stringResource(R.string.subscriptions_settings), { act(SubscriptionsAct.OpenSettings) })
            UmIconButton(UmIcons.PlusLg, stringResource(R.string.subscriptions_add), { act(SubscriptionsAct.Add) }, accent = true)
        }
    }
}

@Composable
private fun Body(state: SubscriptionsState, act: (SubscriptionsAct) -> Unit) {
    if (state.all.isEmpty()) {
        Box(Modifier.fillMaxSize().padding(horizontal = SIDE), Alignment.Center) {
            UmEmpty(
                stringResource(R.string.subscriptions_empty),
                text = stringResource(R.string.subscriptions_empty_text),
                icon = UmIcons.CreditCard2FrontFill,
            ) {
                UmButton(stringResource(R.string.subscriptions_add), { act(SubscriptionsAct.Add) }, kind = UmButtonKind.Primary, size = UmButtonSize.Sm)
            }
        }
        return
    }
    val shown = state.shown
    val running = shown.filter { !it.sub.paused }
    val paused = shown.filter { it.sub.paused }
    // Room at the foot for the undo bar.
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = SIDE, end = SIDE, bottom = 88.dp)) {
        item { Totals(state) }
        if (state.rows.size > ROW_LIMIT) {
            item {
                UmSearchField(
                    state.query,
                    { act(SubscriptionsAct.Query(it)) },
                    Modifier.padding(top = 12.dp),
                    label = stringResource(R.string.subscriptions_search),
                )
            }
        }
        if (state.found.isEmpty()) {
            item {
                UmEmpty(
                    stringResource(R.string.subscriptions_search_none),
                    text = stringResource(R.string.subscriptions_search_none_text),
                    icon = UmIcons.Search,
                ) {
                    UmButton(
                        stringResource(R.string.subscriptions_search_clear),
                        { act(SubscriptionsAct.Query("")) },
                        kind = UmButtonKind.Ghost,
                        size = UmButtonSize.Sm,
                    )
                }
            }
        }
        items(running, key = { it.sub.id }) { Line(it, state, act) }
        if (paused.isNotEmpty()) {
            item {
                Text(
                    stringResource(R.string.subscriptions_paused),
                    UmTheme.type.label,
                    Modifier.padding(top = 16.dp, bottom = 4.dp).semantics { heading() },
                )
            }
            items(paused, key = { it.sub.id }) { Line(it, state, act) }
        }
        if (shown.size < state.found.size) {
            item {
                Box(Modifier.fillMaxWidth(), Alignment.Center) {
                    UmButton(
                        stringResource(R.string.subscriptions_show_all, state.found.size),
                        { act(SubscriptionsAct.ShowAll) },
                        kind = UmButtonKind.Ghost,
                        size = UmButtonSize.Sm,
                    )
                }
            }
        }
    }
}

/** What it costs, one sum per currency. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Totals(state: SubscriptionsState) {
    var all by rememberSaveable { mutableStateOf(false) }
    val totals = state.totals
    val limit = Shared.currencies.limit
    val shown = if (all) totals else totals.take(limit)
    if (totals.isEmpty()) {
        Text(stringResource(R.string.subscriptions_nothing_runs), UmTheme.type.body.copy(color = UmTheme.colors.ink3))
        return
    }
    Column(
        Modifier.fillMaxWidth().umCard("subscriptions totals").padding(16.dp),
        Arrangement.spacedBy(8.dp),
        Alignment.CenterHorizontally,
    ) {
        FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceEvenly, Arrangement.spacedBy(12.dp)) {
            for (total in shown) {
                Column(Modifier.semantics(mergeDescendants = true) {}.padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    val title = if (totals.size == 1) {
                        stringResource(R.string.subscriptions_sum)
                    } else {
                        stringResource(R.string.subscriptions_sum_in, total.currency)
                    }
                    Text(title, UmTheme.type.label)
                    Text(
                        formatMoney(total.month, total.currency),
                        UmTheme.type.body.copy(
                            fontSize = if (totals.size == 1) 32.sp else 22.sp,
                            fontWeight = FontWeight.Bold,
                            fontFeatureSettings = UmType.TABULAR,
                        ),
                    )
                    Text(stringResource(R.string.subscriptions_year, formatMoney(total.year, total.currency)), UmTheme.type.caption)
                }
            }
        }
        if (shown.size < totals.size) {
            UmButton(
                stringResource(R.string.subscriptions_show_currencies, totals.size),
                { all = true },
                kind = UmButtonKind.Ghost,
                size = UmButtonSize.Sm,
            )
        }
    }
}

/** The first letter on the color of the service. In Retro the tile is ink. */
@Composable
internal fun Avatar(presetId: String?, name: String) {
    val colors = UmTheme.colors
    val brand = Color(android.graphics.Color.parseColor(colorFor(presetId, name)))
    val letter = name.trim().let { if (it.isEmpty()) "" else String(Character.toChars(it.codePointAt(0))).uppercase() }
    Box(
        Modifier.size(36.dp).background(colors.mono(brand), RoundedCornerShape(10.dp)).clearAndSetSemantics {},
        Alignment.Center,
    ) {
        Text(
            letter,
            UmTheme.type.rowTitle.copy(
                color = if (colors.mono(brand) == brand) colors.onSolid else colors.cardBg,
                fontWeight = FontWeight.Bold,
            ),
        )
    }
}

private fun priceWords(cycle: String): Int = when (cycle) {
    "weekly" -> R.string.subscriptions_per_week
    "quarterly" -> R.string.subscriptions_per_quarter
    "yearly" -> R.string.subscriptions_per_year
    else -> R.string.subscriptions_per_month
}

/** A tap edits. A hold and the button on the right open the same options. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Line(row: Bill, state: SubscriptionsState, act: (SubscriptionsAct) -> Unit) {
    val colors = UmTheme.colors
    val sub = row.sub
    var menu by remember { mutableStateOf(false) }
    val edit = stringResource(R.string.subscriptions_edit_row)
    val pause = stringResource(if (sub.paused) R.string.subscriptions_resume else R.string.subscriptions_pause)
    val remove = stringResource(R.string.subscriptions_remove)
    val money = formatMoney(sub.amount, sub.currency.ifEmpty { "USD" })
    val next = row.next
    val days = row.daysAway
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier
                .weight(1f)
                .combinedClickable(onClickLabel = edit, onLongClick = { menu = true }) { act(SubscriptionsAct.Edit(sub.id)) }
                .semantics {
                    customActions = listOf(
                        CustomAccessibilityAction(pause) {
                            act(SubscriptionsAct.Pause(sub.id))
                            true
                        },
                        CustomAccessibilityAction(remove) {
                            act(SubscriptionsAct.Delete(sub.id))
                            true
                        },
                    )
                }
                .padding(vertical = 10.dp),
            Arrangement.spacedBy(12.dp),
            Alignment.CenterVertically,
        ) {
            Avatar(sub.presetId, sub.name)
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                Text(sub.name, UmTheme.type.rowTitle.copy(fontSize = 13.sp, color = if (sub.paused) colors.ink4 else colors.ink1))
                if (!sub.paused && next != null && days != null) {
                    val date = next.format(if (next.year == state.today.year) DAY else DAY_AND_YEAR)
                    Text("${billWords(days)} · $date", UmTheme.type.rowMeta.copy(color = if (days <= 1) colors.accent else colors.ink4))
                }
            }
            Column(Modifier.widthIn(max = 150.dp), Arrangement.spacedBy(2.dp), Alignment.End) {
                val small = UmTheme.type.rowMeta.copy(textAlign = TextAlign.End)
                Text(
                    stringResource(priceWords(sub.cycle), money),
                    UmTheme.type.rowTitle.copy(fontSize = 13.sp, fontFeatureSettings = UmType.TABULAR, textAlign = TextAlign.End),
                )
                if (sub.cycle != "monthly") {
                    val month = Math.round(monthlyCost(sub.amount, sub.cycle) * 100) / 100.0
                    Text(stringResource(R.string.subscriptions_per_month, formatMoney(month, sub.currency.ifEmpty { "USD" })), small)
                }
            }
        }
        Box {
            UmIconButton(R.drawable.ic_expense_more, stringResource(R.string.subscriptions_options, sub.name), { menu = true })
            DropdownMenu(menu, { menu = false }, containerColor = colors.modalBg) {
                for ((words, icon, what) in listOf(
                    Triple(edit, UmIcons.PencilFill, SubscriptionsAct.Edit(sub.id)),
                    Triple(pause, if (sub.paused) UmIcons.PlayCircleFill else UmIcons.PauseCircleFill, SubscriptionsAct.Pause(sub.id)),
                    Triple(remove, UmIcons.Trash3Fill, SubscriptionsAct.Delete(sub.id)),
                )) {
                    val danger = what is SubscriptionsAct.Delete
                    DropdownMenuItem(
                        text = { Text(words, UmTheme.type.body.copy(color = if (danger) colors.danger else colors.ink1)) },
                        leadingIcon = {
                            Icon(painterResource(icon), null, Modifier.size(14.dp), tint = if (danger) colors.danger else colors.ink3)
                        },
                        onClick = {
                            menu = false
                            act(what)
                        },
                    )
                }
            }
        }
    }
}

/** The one setting of the extension. */
@Composable
internal fun SubscriptionsSettingsDialog(total: Boolean, act: (SubscriptionsAct) -> Unit, close: () -> Unit) {
    val title = stringResource(R.string.subscriptions_settings)
    val smallest = stringResource(R.string.subscriptions_smallest)
    val hint = stringResource(R.string.subscriptions_smallest_hint)
    val options = listOf(
        UmOption(true, stringResource(R.string.subscriptions_total)),
        UmOption(false, stringResource(R.string.subscriptions_next)),
    )
    UmStepDialog(
        title = title,
        icon = UmIcons.CreditCard2FrontFill,
        onClose = close,
        steps = listOf(
            UmStep(title) {
                UmRow(smallest, description = hint)
                UmSegmented(options, total, { if (it != total) act(SubscriptionsAct.Smallest(it)) }, smallest)
            },
        ),
    )
}

@Composable
private fun Text(text: String, style: TextStyle, modifier: Modifier = Modifier) {
    BasicText(text, modifier, style)
}
