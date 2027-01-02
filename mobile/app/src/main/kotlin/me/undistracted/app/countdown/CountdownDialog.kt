package me.undistracted.app.countdown

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.countdown.newCountdownId
import me.undistracted.data.countdown.saveCountdown
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmDateMode
import me.undistracted.design.ui.UmDateTime
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSegmentedDateTime
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.countdown.Countdown
import me.undistracted.model.countdown.localMs
import me.undistracted.model.countdown.modeOf
import me.undistracted.model.countdown.nextOccurrence
import me.undistracted.model.countdown.spanTo

private class Opened(val editing: Countdown?, val dateFormat: String, val clock24: Boolean)

private val TIME = DateTimeFormatter.ofPattern("HH:mm")

/** Add a countdown, or change the one [itemId] names. It saves by itself. */
@Composable
internal fun CountdownDialog(ws: Workspace, itemId: String?, close: () -> Unit) {
    val opened by produceState<Opened?>(null, ws, itemId) {
        val editing = itemId?.let { wanted -> ws.countdowns.now().firstOrNull { it.id == wanted } }
        if (itemId != null && editing == null) {
            close()
            return@produceState
        }
        suspend fun app(field: String) = ws.settings.app(field) { (it as? JsonPrimitive)?.content }.first()
        value = Opened(editing, app("dateFormat") ?: "gregorian", app("clockFormat") != "12h")
    }
    opened?.let { Form(ws, it, close) }
}

@Composable
private fun Form(ws: Workspace, opened: Opened, close: () -> Unit) {
    val graph = LocalContext.current.graph
    val scope = rememberCoroutineScope()
    val zone = ZoneId.systemDefault()
    val now = graph.now()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val editing = opened.editing

    var name by rememberSaveable { mutableStateOf(editing?.title.orEmpty()) }
    var date by rememberSaveable { mutableStateOf(editing?.targetDate.orEmpty()) }
    var time by rememberSaveable { mutableStateOf(editing?.targetTime.orEmpty()) }
    var repeat by rememberSaveable { mutableStateOf(editing?.repeat?.ifEmpty { null } ?: "none") }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

    val day = runCatching { LocalDate.parse(date) }.getOrNull()
    val item = Countdown("", name.trim(), date, time, repeat, "", JsonObject(emptyMap()))
    val mode = if (day == null) "countdown" else modeOf(item, now, zone)
    val ready = name.isNotBlank() && day != null

    fun save() {
        if (!ready || busy) return
        busy = true
        failed = false
        // Outlives the dialog, so a save is never cut in half.
        val done = graph.scope.async {
            ws.saveCountdown(
                item.copy(
                    id = editing?.id ?: newCountdownId(graph.now()),
                    mode = mode,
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

    val summary = if (day == null) {
        stringResource(R.string.countdown_when_hint)
    } else {
        val up = mode == "since"
        val target = if (up) localMs(date, time.ifEmpty { "00:00" }, zone)!! else nextOccurrence(item, now, zone)
        stringResource(if (up) R.string.countdown_behind else R.string.countdown_ahead, spanTo(target, now))
    }

    val nameLabel = stringResource(R.string.countdown_name)
    val placeholder = stringResource(R.string.countdown_name_placeholder)
    val whenLabel = stringResource(R.string.countdown_when)
    val repeatLabel = stringResource(R.string.countdown_repeat)
    val repeats = listOf(
        UmOption("none", stringResource(R.string.countdown_once)),
        UmOption("weekly", stringResource(R.string.countdown_weekly)),
        UmOption("monthly", stringResource(R.string.countdown_monthly)),
        UmOption("yearly", stringResource(R.string.countdown_yearly)),
    )

    val adding = editing == null
    val title = stringResource(if (adding) R.string.countdown_add else R.string.countdown_edit)
    UmStepDialog(
        title = title,
        icon = UmIcons.HourglassSplit,
        submit = stringResource(if (adding) R.string.countdown_submit else R.string.countdown_save),
        onSubmit = ::save,
        onClose = close,
        busy = busy,
        anytime = true,
        dirty = name != editing?.title.orEmpty() || date != editing?.targetDate.orEmpty() ||
            time != editing?.targetTime.orEmpty() || repeat != (editing?.repeat?.ifEmpty { null } ?: "none"),
        error = if (failed) stringResource(R.string.countdown_full) else null,
        steps = listOf(
            UmStep(title, valid = ready) {
                UmField(name, { name = it }, nameLabel, placeholder = placeholder)
                UmSegmentedDateTime(
                    UmDateTime(date = day, time = runCatching { LocalTime.parse(time) }.getOrNull()),
                    { picked ->
                        date = picked.date?.toString().orEmpty()
                        time = picked.time?.format(TIME).orEmpty()
                    },
                    whenLabel,
                    today,
                    mode = UmDateMode.DateTime,
                    dateFormat = opened.dateFormat,
                    clock24 = opened.clock24,
                )
                Words(summary, UmTheme.type.caption)
            },
            UmStep(repeatLabel, valid = ready) {
                UmSection(repeatLabel) {
                    UmSegmented(repeats, repeat, { repeat = it }, repeatLabel)
                }
                Words(summary, UmTheme.type.caption)
            },
        ),
    )
}
