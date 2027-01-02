package me.undistracted.app.subscriptions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.store.Workspace
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmAmountField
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
import me.undistracted.model.expense.parseAmount
import me.undistracted.model.shared.Shared
import me.undistracted.model.subscriptions.Subscription
import me.undistracted.model.subscriptions.billWords
import me.undistracted.model.subscriptions.currenciesInUse
import me.undistracted.model.subscriptions.nextRenewalDate
import me.undistracted.model.time.getCurrencySymbol

/** What the dialog starts from. [editing] is null when it adds. */
private class Opened(val editing: Subscription?, val inUse: List<String>, val dateFormat: String)

/** Add a subscription, or change the one [itemId] names. It saves by itself. */
@Composable
internal fun SubscriptionDialog(ws: Workspace, itemId: String?, close: () -> Unit) {
    val opened by produceState<Opened?>(null, ws, itemId) {
        val all = ws.subscriptions.now()
        val editing = itemId?.let { wanted -> all.firstOrNull { it.id == wanted } }
        if (itemId != null && editing == null) {
            close()
            return@produceState
        }
        val dateFormat = ws.settings.app("dateFormat") { (it as? JsonPrimitive)?.content ?: "gregorian" }.first()
        value = Opened(editing, currenciesInUse(all), dateFormat)
    }
    opened?.let { Form(ws, it, close) }
}

/** The amount 0 is a free plan, which the extension takes too. */
private fun price(text: String): Double? =
    parseAmount(text)?.toDouble() ?: text.trim().takeIf { it.matches(Regex("0+([.,]0*)?")) }?.let { 0.0 }

@Composable
private fun Form(ws: Workspace, opened: Opened, close: () -> Unit) {
    val graph = LocalContext.current.graph
    val scope = rememberCoroutineScope()
    val today = Instant.ofEpochMilli(graph.now()).atZone(ZoneId.systemDefault()).toLocalDate()
    val editing = opened.editing

    val firstName = editing?.name.orEmpty()
    val firstAmount = remember {
        editing?.amount?.takeIf { it.isFinite() }?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() }.orEmpty()
    }
    val firstCurrency = editing?.currency?.ifEmpty { null } ?: opened.inUse.firstOrNull() ?: "USD"
    val firstCycle = editing?.cycle?.ifEmpty { null } ?: "monthly"
    // The next bill, which is what the person knows. A new one starts with tomorrow.
    val firstDate = rememberSaveable {
        editing?.let { runCatching { nextRenewalDate(it.startDate, it.cycle, today.toString()) }.getOrNull() }
            ?: today.plusDays(1).toString()
    }

    var name by rememberSaveable { mutableStateOf(firstName) }
    var preset by rememberSaveable { mutableStateOf(editing?.presetId) }
    var amount by rememberSaveable { mutableStateOf(firstAmount) }
    var currency by rememberSaveable { mutableStateOf(firstCurrency) }
    var cycle by rememberSaveable { mutableStateOf(firstCycle) }
    var date by rememberSaveable { mutableStateOf(firstDate) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

    val value = price(amount)
    val named = name.isNotBlank()

    fun type(next: String) {
        name = next
        preset = Shared.subscriptions.firstOrNull { it.name == next }?.id
    }

    fun save() {
        if (!named || value == null || busy) return
        busy = true
        failed = false
        // Outlives the dialog, so a save is never cut in half.
        val done = graph.scope.async {
            ws.subscriptions.save(
                Subscription(
                    id = editing?.id ?: UUID.randomUUID().toString(),
                    presetId = preset,
                    name = name.trim(),
                    amount = if (editing != null && amount == firstAmount) editing.amount else value,
                    currency = currency,
                    cycle = cycle,
                    // The stored anchor stays unless the date was changed, so month ends do not drift.
                    startDate = if (editing != null && date == firstDate) editing.startDate else date,
                    paused = editing?.paused ?: false,
                    json = editing?.json ?: JsonObject(emptyMap()),
                ),
            )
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

    val nameLabel = stringResource(R.string.subscriptions_name)
    val namePlaceholder = stringResource(R.string.subscriptions_name_placeholder)
    val popular = stringResource(R.string.subscriptions_popular)
    val priceLabel = stringResource(R.string.subscriptions_price)
    val currencyLabel = stringResource(R.string.subscriptions_currency)
    val cycleLabel = stringResource(R.string.subscriptions_cycle)
    val dateLabel = stringResource(R.string.subscriptions_date)
    val cycles = listOf(
        UmOption("weekly", stringResource(R.string.subscriptions_weekly)),
        UmOption("monthly", stringResource(R.string.subscriptions_monthly)),
        UmOption("quarterly", stringResource(R.string.subscriptions_quarterly)),
        UmOption("yearly", stringResource(R.string.subscriptions_yearly)),
    )
    val every = stringResource(
        when (cycle) {
            "weekly" -> R.string.subscriptions_every_week
            "quarterly" -> R.string.subscriptions_every_quarter
            "yearly" -> R.string.subscriptions_every_year
            else -> R.string.subscriptions_every_month
        },
    )
    // A date in the past counts on from there, as the extension does.
    val next = LocalDate.parse(nextRenewalDate(date, cycle, today.toString()))
    val then = stringResource(R.string.subscriptions_then, billWords(ChronoUnit.DAYS.between(today, next)), every)
    val currencies = remember(currency) {
        val known = Shared.currencies.items.associateBy { it.code }
        (listOf(currency) + opened.inUse + known.keys).distinct()
            .map { code -> UmOption(code, known[code]?.let { "$code · ${it.name}" } ?: code) }
    }

    val nameField: @Composable () -> Unit = {
        UmField(name, ::type, nameLabel, placeholder = namePlaceholder)
    }
    val cost: @Composable () -> Unit = {
        UmAmountField(amount, { amount = it }, priceLabel, currency = getCurrencySymbol(currency), imeAction = ImeAction.Done)
        UmSection(currencyLabel) {
            UmSelect(currencies, currency, { currency = it }, currencyLabel)
        }
        UmSection(cycleLabel) {
            UmSegmented(cycles, cycle, { cycle = it }, cycleLabel)
        }
        UmSegmentedDateTime(
            UmDateTime(date = LocalDate.parse(date)),
            { picked -> picked.date?.let { date = it.toString() } },
            dateLabel,
            today,
            mode = UmDateMode.Date,
            dateFormat = opened.dateFormat,
        )
        BasicText(then, style = UmTheme.type.caption)
    }

    val adding = editing == null
    val title = stringResource(if (adding) R.string.subscriptions_add else R.string.subscriptions_edit)
    val steps = if (adding) {
        listOf(
            UmStep(stringResource(R.string.subscriptions_what), stringResource(R.string.subscriptions_what_hint), named) {
                nameField()
                UmSection(popular) {
                    @OptIn(ExperimentalLayoutApi::class)
                    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        Shared.subscriptions.forEach {
                            UmChip(it.name, selected = preset == it.id, onClick = { type(it.name) })
                        }
                    }
                }
            },
            UmStep(stringResource(R.string.subscriptions_cost), stringResource(R.string.subscriptions_cost_hint), value != null) { cost() },
        )
    } else {
        listOf(
            UmStep(title, valid = named && value != null) {
                nameField()
                cost()
            },
        )
    }
    UmStepDialog(
        title = title,
        subtitle = if (adding) null else stringResource(R.string.subscriptions_cost_hint),
        icon = UmIcons.CreditCard2FrontFill,
        submit = if (adding) title else stringResource(R.string.subscriptions_save),
        onSubmit = ::save,
        onClose = close,
        busy = busy,
        dirty = name != firstName || amount != firstAmount || currency != firstCurrency || cycle != firstCycle || date != firstDate,
        error = if (failed) stringResource(R.string.subscriptions_full) else null,
        steps = steps,
    )
}
