package me.undistracted.app.occasions

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import java.time.Instant
import java.time.Month
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.R
import me.undistracted.app.countdown.Words
import me.undistracted.app.graph
import me.undistracted.data.occasions.occasions
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.daysAway
import me.undistracted.model.occasions.daysLabel
import me.undistracted.model.occasions.nextOccurrence

private class Opened(val editing: Occasion?)

/** Add a special day, or change the one [itemId] names. Days of Google Contacts are not changed here. */
@Composable
internal fun OccasionsDialog(ws: Workspace, itemId: String?, close: () -> Unit) {
    val opened by produceState<Opened?>(null, ws, itemId) {
        val editing = itemId?.let { wanted -> ws.occasions.now().firstOrNull { it.id == wanted } }
        if (itemId != null && editing == null) close() else value = Opened(editing)
    }
    opened?.let { Form(ws, it.editing, close) }
}

@Composable
private fun Form(ws: Workspace, editing: Occasion?, close: () -> Unit) {
    val graph = LocalContext.current.graph
    val scope = rememberCoroutineScope()
    val zone = ZoneId.systemDefault()
    val now = graph.now()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()

    var type by rememberSaveable { mutableStateOf(editing?.type?.ifEmpty { null } ?: "birthday") }
    var name by rememberSaveable { mutableStateOf(editing?.name.orEmpty()) }
    var month by rememberSaveable { mutableIntStateOf(editing?.month ?: today.monthValue) }
    var day by rememberSaveable { mutableIntStateOf(editing?.day ?: today.dayOfMonth) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

    // A leap year, so that every day a month can have is there.
    val length = YearMonth.of(2000, month.coerceIn(1, 12)).lengthOfMonth()

    fun save() {
        if (name.isBlank() || busy) return
        busy = true
        failed = false
        val done = graph.scope.async {
            ws.occasions.save(
                Occasion(
                    id = editing?.id ?: "manual_${graph.now()}",
                    name = name.trim(),
                    type = type,
                    month = month,
                    day = day.coerceAtMost(length),
                    source = "manual",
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

    val kind = stringResource(R.string.occasions_kind)
    val kinds = listOf(
        UmOption("birthday", stringResource(R.string.occasions_birthday)),
        UmOption("anniversary", stringResource(R.string.occasions_anniversary)),
        UmOption("other", stringResource(R.string.occasions_other)),
    )
    val (label, placeholder) = when (type) {
        "anniversary" -> R.string.occasions_whose_anniversary to R.string.occasions_pair_placeholder
        "other" -> R.string.occasions_name to R.string.occasions_other_placeholder
        else -> R.string.occasions_whose_birthday to R.string.occasions_person_placeholder
    }
    val nameLabel = stringResource(label)
    val hint = stringResource(placeholder)
    val monthLabel = stringResource(R.string.occasions_month)
    val dayLabel = stringResource(R.string.occasions_day)
    val months = (1..12).map { UmOption(it, Month.of(it).getDisplayName(TextStyle.FULL, Locale.ENGLISH)) }
    val days = (1..length).map { UmOption(it, "$it") }
    val away = daysAway(nextOccurrence(month.toDouble(), day.toDouble(), now, zone), now, zone)
    val soon = if (away == 0L) {
        stringResource(R.string.occasions_today)
    } else {
        stringResource(R.string.occasions_next, daysLabel(away, now, zone).replaceFirstChar { it.lowercase() })
    }

    val adding = editing == null
    val title = stringResource(if (adding) R.string.occasions_new else R.string.occasions_edit)
    UmStepDialog(
        title = title,
        icon = UmIcons.PersonHeart,
        submit = stringResource(if (adding) R.string.occasions_submit else R.string.occasions_save),
        onSubmit = ::save,
        onClose = close,
        busy = busy,
        dirty = name != editing?.name.orEmpty() ||
            editing != null && (type != editing.type || month != editing.month || day != editing.day),
        error = if (failed) stringResource(R.string.occasions_full) else null,
        steps = listOf(
            UmStep(title, valid = name.isNotBlank()) {
                UmSegmented(kinds, type, { type = it }, kind)
                UmField(name, { name = it }, nameLabel, placeholder = hint)
                UmSection(monthLabel) { UmSelect(months, month, { month = it }, monthLabel) }
                UmSection(dayLabel) { UmSelect(days, day.coerceAtMost(length), { day = it }, dayLabel) }
                Words(soon, UmTheme.type.caption)
            },
        ),
    )
}
