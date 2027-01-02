package me.undistracted.widgets.subscriptions

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.design.WidgetTheme
import me.undistracted.model.subscriptions.Subscription
import me.undistracted.model.subscriptions.chipTone
import me.undistracted.model.subscriptions.colorFor
import me.undistracted.model.subscriptions.computeRows
import me.undistracted.model.subscriptions.cyclePer
import me.undistracted.model.subscriptions.formatIn
import me.undistracted.model.subscriptions.totalsByCurrency
import me.undistracted.model.time.formatMoney
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** An amount as it is shown, in full and for little room. */
@Serializable
data class SubsMoney(val full: String, val short: String = full)

/**
 * One subscription. [price] is "$14/mo". [due] is "in 5 days", empty for a paused one and for
 * a date that cannot be read. [tone] is "today", "soon", "near" or "far".
 */
@Serializable
data class SubsRow(
    val id: String,
    val name: String,
    val color: String,
    val price: String,
    val due: String,
    val tone: String = "far",
    val paused: Boolean = false,
)

/**
 * [totals] holds the two first sums per month of the [currencies] in use, paused ones left out.
 * [rows] are the next bills first. [count] is how many there are in all.
 */
@Serializable
data class SubsData(
    val showTotal: Boolean = true,
    val totals: List<SubsMoney> = emptyList(),
    val currencies: Int = 0,
    val rows: List<SubsRow> = emptyList(),
    val count: Int = 0,
)

private const val HIDDEN = "••••"

/** "$1.2M", for where the whole amount does not fit. */
private fun shortMoney(amount: Double, currency: String): String {
    val (unit, letter) = listOf(1e9 to "B", 1e6 to "M", 1e4 to "K").firstOrNull { abs(amount) >= it.first }
        ?: return formatMoney(Math.round(amount).toDouble(), currency, 0)
    val per = if (letter == "K") 1e3 else unit
    // Cut, never rounded up: 999,999 is not "1000K".
    val tenths = floor(amount / per * 10) / 10
    return formatMoney(tenths, currency, if (tenths == floor(tenths)) 0 else 1) + letter
}

/** The subscriptions of one profile. It is one list, whichever widget shows it. */
object SubscriptionsWidget : WidgetSpec<SubsData> {
    override val type = "subscriptions"
    override val serializer = SubsData.serializer()
    override val panel = SubscriptionsPanel
    override val hideLabel = R.string.w_subscriptions_hide

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): SubsData =
        dataOf(
            ws.subscriptions.now(),
            ws.subscriptions.showMonthlyTotal().first(),
            Instant.ofEpochMilli(now).atZone(zone).toLocalDate(),
            hidden = key.local["hide"] == JsonPrimitive(true),
        )

    internal fun dataOf(subs: List<Subscription>, showTotal: Boolean, today: LocalDate, hidden: Boolean): SubsData {
        val totals = totalsByCurrency(subs)
        return SubsData(
            showTotal = showTotal,
            totals = totals.take(2).map {
                if (hidden) SubsMoney(HIDDEN) else SubsMoney(formatMoney(it.month, it.currency), shortMoney(it.month, it.currency))
            },
            currencies = totals.size,
            rows = computeRows(subs, today).take(WIDGET_ROWS).map { (sub, _, days) ->
                val money = if (hidden) HIDDEN else formatMoney(sub.amount, sub.currency.ifEmpty { "USD" })
                SubsRow(
                    id = sub.id,
                    name = sub.name,
                    color = colorFor(sub.presetId, sub.name),
                    price = "$money/${cyclePer(sub.cycle)}",
                    due = if (sub.paused || days == null) "" else formatIn(days),
                    tone = days?.let(::chipTone) ?: "far",
                    paused = sub.paused,
                )
            },
            count = subs.size,
        )
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> =
        combine(ws.subscriptions.all, ws.subscriptions.showMonthlyTotal()) { _, _ -> }

    /** "in 5 days" changes at midnight. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long =
        Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()

    override suspend fun summary(ws: Workspace, instanceId: String): String? {
        val count = ws.subscriptions.now().size
        return if (count == 0) null else String.format(Locale.ENGLISH, if (count == 1) "%d subscription" else "%d subscriptions", count)
    }

    override fun samples(): Map<String, SubsData> {
        fun row(i: Int, name: String, color: String, price: String, due: String, tone: String) =
            SubsRow("s$i", name, color, price, due, tone)
        val rows = listOf(
            row(1, "Netflix", "#E50914", "$15.49/mo", "Tomorrow", "soon"),
            row(2, "Spotify", "#1DB954", "$9.99/mo", "in 5 days", "near"),
            row(3, "Cloud storage", "#1D4ED8", "$2.99/mo", "in 12 days", "far"),
            row(4, "Gym", "#0F766E", "$30/mo", "in 3 weeks", "far"),
            row(5, "Domain name", "#7C3AED", "$14/yr", "in 5 months", "far"),
        )
        val full = SubsData(totals = listOf(SubsMoney("$59.64", "$60")), currencies = 1, rows = rows, count = rows.size)
        return linkedMapOf(
            "full" to full,
            "empty" to SubsData(),
            "next" to full.copy(showTotal = false),
            "currencies" to SubsData(
                totals = listOf(SubsMoney("Rs\u00A0123,456,789.50", "Rs\u00A0123.4M"), SubsMoney("$59.64", "$60")),
                currencies = 4,
                rows = listOf(
                    row(1, "A very long name of a service that renews every single week", "#C2410C", "Rs\u00A012,000,000/wk", "Today", "today"),
                    row(2, "पत्रिका", "#B45309", "₹499/qtr", "Next Year", "far"),
                ) + rows,
                count = 42,
            ),
            "paused" to SubsData(rows = rows.take(3).map { it.copy(due = "", paused = true) }, count = 3),
        )
    }

    @Composable
    override fun Face(data: SubsData, box: FaceBox, theme: WidgetTheme) = SubscriptionsFace(data, box, theme)
}

class SubscriptionsGlance : UmGlanceWidget(SubscriptionsWidget)

class SubscriptionsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = SubscriptionsGlance()
}
