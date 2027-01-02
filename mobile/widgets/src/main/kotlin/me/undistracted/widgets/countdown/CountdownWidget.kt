package me.undistracted.widgets.countdown

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import me.undistracted.data.countdown.CountdownSources
import me.undistracted.data.countdown.countdownSources
import me.undistracted.data.countdown.countdownSourcesNow
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.countdown.DAY_MS
import me.undistracted.model.countdown.Pick
import me.undistracted.model.countdown.phrase
import me.undistracted.model.countdown.pickTarget
import me.undistracted.model.events.fmt12
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/**
 * [big] is the figure or the word, [unit] what stands under a figure, as "days until". [until]
 * is the moment a running clock counts down to, in the last day only, else 0. [empty] is true
 * with nothing to count to.
 */
@Serializable
data class CountData(
    val title: String = "",
    val big: String = "",
    val unit: String = "",
    val date: String = "",
    val until: Long = 0,
    val since: Boolean = false,
    val gone: Boolean = false,
    val empty: Boolean = false,
)

private val SHORT = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH)
private val LONG = DateTimeFormatter.ofPattern("MMM d, uuuu", Locale.ENGLISH)
private val NUMBER = Regex("\\d+")

/** One countdown, event or special day: what the widget's pin says, else the next one. */
object CountdownWidget : WidgetSpec<CountData> {
    override val type = "countdown"
    override val serializer = CountData.serializer()
    override val panel = CountdownPanel

    private suspend fun pick(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Pick {
        val from: CountdownSources = ws.countdownSourcesNow()
        return pickTarget(ws.countdowns.pin(key.instanceId).first(), from.events, from.custom, now, zone)
    }

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): CountData =
        dataOf(pick(ws, key, now, zone), now, zone)

    /** With [clock] the last day counts down by itself, else it is said in words like any other. */
    fun dataOf(pick: Pick, now: Long, zone: ZoneId, clock: Boolean = true): CountData {
        val shown = pick.shown ?: return CountData(gone = pick.gone, empty = true)
        val at = Instant.ofEpochMilli(shown.at).atZone(zone)
        val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val left = shown.at - now
        val running = clock && !shown.since && left in 1..DAY_MS
        var big = ""
        var unit = ""
        if (!running) {
            if (!shown.since && left <= 0) {
                big = if (left > -DAY_MS) "Now" else "Over"
            } else {
                val words = phrase(shown, now, zone)
                val number = NUMBER.find(words)?.value
                if (number == null) {
                    big = words.replaceFirstChar { it.uppercase() }
                } else {
                    big = number
                    val rest = words.substringAfter(number).removeSuffix(" ago").trim()
                    unit = "$rest ${if (shown.since || words.endsWith("ago")) "since" else "until"}"
                }
            }
        }
        val date = dayWords(at.toLocalDate(), today)
        return CountData(
            title = shown.title,
            big = big,
            unit = unit,
            date = listOfNotNull(fmt12(shown.time), date.takeUnless { it.equals(big, ignoreCase = true) }).joinToString(" · "),
            until = if (running) shown.at else 0,
            since = shown.since,
            gone = pick.gone,
        )
    }

    private fun dayWords(day: LocalDate, today: LocalDate): String = when (day) {
        today -> "Today"
        today.plusDays(1) -> "Tomorrow"
        today.minusDays(1) -> "Yesterday"
        else -> day.format(if (day.year == today.year) SHORT else LONG)
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> =
        combine(ws.countdownSources(), ws.countdowns.pin(key.instanceId)) { _, _ -> }

    /** The running clock needs nothing until it is done. The words change at midnight. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long {
        val shown = pick(ws, key, now, zone).shown
        val midnight = Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1)
            .atStartOfDay(zone).toInstant().toEpochMilli()
        return when {
            shown == null -> midnight
            shown.since -> {
                val gone = now - shown.at
                val step = if (gone < 3_600_000) 60_000L else 3_600_000L
                if (gone in 0 until DAY_MS) shown.at + (gone / step + 1) * step else midnight
            }
            shown.at <= now -> midnight
            shown.at - now <= DAY_MS -> shown.at
            else -> minOf(midnight, shown.at - DAY_MS)
        }
    }

    override suspend fun summary(ws: Workspace, instanceId: String): String? {
        val key = WidgetKey(type, ws.profileId, instanceId, kotlinx.serialization.json.JsonObject(emptyMap()))
        return pick(ws, key, System.currentTimeMillis(), ZoneId.systemDefault()).shown?.title?.ifEmpty { null }
    }

    override fun samples(): Map<String, CountData> {
        val full = CountData("Summer trip", "12", "days until", "Jun 12")
        return linkedMapOf(
            "full" to full,
            "empty" to CountData(empty = true),
            "word" to CountData("Team call", "Tomorrow", "", "3:00 PM"),
            "since" to CountData("Moved to the new flat", "2", "years since", "Mar 4, 2025", since = true),
            "long" to CountData(
                "A very long name of a day that nobody can say in one breath at all",
                "11", "months until", "Nov 30, 2027", gone = true,
            ),
            "devanagari" to CountData("दशैं बिदा", "3", "weeks until", "Oct 19"),
        )
    }

    @Composable
    override fun Face(data: CountData, box: FaceBox, theme: WidgetTheme) = CountdownFace(data, box, theme)
}

class CountdownGlance : UmGlanceWidget(CountdownWidget)

class CountdownReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = CountdownGlance()
}
