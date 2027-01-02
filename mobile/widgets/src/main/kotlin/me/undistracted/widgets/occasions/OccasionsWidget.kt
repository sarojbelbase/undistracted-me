package me.undistracted.widgets.occasions

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import me.undistracted.data.occasions.allDays
import me.undistracted.data.occasions.allDaysNow
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.avatarColor
import me.undistracted.model.occasions.avatarLetter
import me.undistracted.model.occasions.computeUpcoming
import me.undistracted.model.occasions.dayLabel
import me.undistracted.model.occasions.daysLabel
import me.undistracted.model.occasions.occasionTitle
import me.undistracted.model.occasions.typeLabel
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** One day. [what] is "Birthday · Dec 27", [due] "in 3 days". [own] days can be changed here. */
@Serializable
data class DayRow(
    val id: String,
    val name: String,
    val title: String,
    val what: String,
    val days: Long,
    val due: String,
    val color: String,
    val letter: String,
    val own: Boolean = true,
)

/** The soonest [rows] of [count] days. */
@Serializable
data class DaysData(val rows: List<DayRow> = emptyList(), val count: Int = 0)

/** The birthdays and other days added by hand and those of Google Contacts. */
object OccasionsWidget : WidgetSpec<DaysData> {
    override val type = "occasions"
    override val serializer = DaysData.serializer()
    override val panel = OccasionsPanel

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): DaysData =
        dataOf(ws.allDaysNow(), now, zone)

    fun dataOf(days: List<Occasion>, now: Long, zone: ZoneId, most: Int = WIDGET_ROWS): DaysData {
        val all = computeUpcoming(days, now, zone, Int.MAX_VALUE)
        return DaysData(
            rows = all.take(most).map { (day, next, away) ->
                DayRow(
                    id = day.id,
                    name = day.name,
                    title = occasionTitle(day.name, day.type, day.source),
                    what = "${typeLabel(day.type)} · ${dayLabel(day.month, day.day)}",
                    days = away,
                    due = daysLabel(away, now, zone),
                    color = avatarColor(day.name),
                    letter = avatarLetter(day.name),
                    own = day.source == "manual",
                )
            },
            count = all.size,
        )
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.allDays().map {}

    /** "in 3 days" changes at midnight. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long =
        Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()

    override suspend fun summary(ws: Workspace, instanceId: String): String? {
        val count = ws.allDaysNow().size
        return if (count == 0) null else String.format(Locale.ENGLISH, if (count == 1) "%d special day" else "%d special days", count)
    }

    override fun samples(): Map<String, DaysData> {
        fun row(i: Int, name: String, title: String, what: String, days: Long, due: String, color: String) =
            DayRow("d$i", name, title, what, days, due, color, name.substring(0, 1))
        val rows = listOf(
            row(1, "Asha", "Asha's birthday", "Birthday · Jan 4", 3, "in 3 days", "#c0392b"),
            row(2, "Grandparents", "Grandparents' anniversary", "Anniversary · Jan 20", 19, "in 3 weeks", "#1a6aa0"),
            row(3, "Moving day", "Moving day", "Special day · Feb 2", 32, "Next Month", "#1e8c5a"),
            row(4, "Sam", "Sam's birthday", "Birthday · Mar 9", 67, "in 2 months", "#5b3db8"),
        )
        return linkedMapOf(
            "full" to DaysData(rows, rows.size),
            "empty" to DaysData(),
            "today" to DaysData(listOf(rows[0].copy(days = 0, due = "Today")) + rows.drop(1), 4),
            "long" to DaysData(
                listOf(
                    row(1, "A very long name of somebody that does not end", "A very long name of somebody that does not end's birthday", "Birthday · Dec 30", 363, "in 11 months", "#6b6b6b"),
                    row(2, "सीता", "सीता's birthday", "Birthday · Dec 31", 364, "in 11 months", "#b08800"),
                ) + rows,
                42,
            ),
        )
    }

    @Composable
    override fun Face(data: DaysData, box: FaceBox, theme: WidgetTheme) = OccasionsFace(data, box, theme)
}

class OccasionsGlance : UmGlanceWidget(OccasionsWidget)

class OccasionsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = OccasionsGlance()
}
