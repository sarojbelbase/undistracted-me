package me.undistracted.widgets.datetoday

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.clock.dateNextChange
import me.undistracted.model.time.getDateParts
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

@Serializable
data class DateData(val weekday: String, val month: String, val day: String, val year: String)

private val NEPALI = setOf("bs", "ne", "bikramSambat")

/** True for Bikram Sambat: the widget's own [field], or the calendar in Settings when it says "system". */
internal suspend fun nepali(ws: Workspace, key: WidgetKey, field: String): Boolean {
    val own = (ws.settings.widget(key.instanceId).first()[field] as? JsonPrimitive)?.content ?: "system"
    val value = if (own != "system") own else ws.settings.app("dateFormat") { (it as? JsonPrimitive)?.content }.first()
    return value in NEPALI
}

object DateTodayWidget : WidgetSpec<DateData> {
    override val type = "dateToday"
    override val panel = DateTodayPanel
    override val serializer = DateData.serializer()

    private suspend fun language(ws: Workspace, key: WidgetKey) = if (nepali(ws, key, "language")) "ne" else "en"

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): DateData {
        // Outside the Nepali table the English date is shown.
        val parts = getDateParts(language(ws, key), now, zone) ?: getDateParts("en", now, zone)!!
        return DateData(parts.weekday, parts.month, parts.day, parts.year)
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = emptyFlow()

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId) =
        dateNextChange(language(ws, key), now, zone)

    override fun samples() = linkedMapOf(
        "full" to DateData("Friday", "January", "01", "2027"),
        "nepali" to DateData("Wednesday", "Mangsir", "30", "2083"),
    )

    @Composable
    override fun Face(data: DateData, box: FaceBox, theme: WidgetTheme) = DateFace(data, box, theme)
}

class DateTodayGlance : UmGlanceWidget(DateTodayWidget)

class DateTodayReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = DateTodayGlance()
}
