package me.undistracted.widgets.clock

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.DateTimeException
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.clock.clockFormat
import me.undistracted.model.clock.clockNextChange
import me.undistracted.model.clock.getTimeParts
import me.undistracted.model.clock.zoneName
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** An extra clock. [tz] is an IANA id the phone knows. */
@Serializable
data class ZoneRow(val tz: String, val name: String)

/** No time in here: TextClock draws it. [twelve] picks 12 or 24 hours. */
@Serializable
data class ClockData(
    val twelve: Boolean,
    val weekday: String,
    val prefix: String,
    val label: String,
    val zones: List<ZoneRow>,
)

object ClockWidget : WidgetSpec<ClockData> {
    override val type = "clock"
    override val panel = ClockPanel
    override val serializer = ClockData.serializer()

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): ClockData {
        val settings = ws.settings.widget(key.instanceId).first()
        val inSettings = ws.settings.app("clockFormat") { (it as? JsonPrimitive)?.content }.first()
        val chosen = (settings["format"] as? JsonPrimitive)?.content ?: "system"
        val format = clockFormat(chosen, inSettings == "12h")
        val parts = getTimeParts(format, now, zone)
        val zones = (settings["timezones"] as? JsonArray).orEmpty()
            .mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
            .take(2)
            .map { ZoneRow(known(it, zone), zoneName(it)) }
        return ClockData(format == "12h", parts.weekday, parts.greeting.prefix, parts.greeting.label, zones)
    }

    // An id that is no zone shows the phone's time, as in the extension.
    private fun known(tz: String, zone: ZoneId): String = try {
        ZoneId.of(tz).id
    } catch (_: DateTimeException) {
        zone.id
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = emptyFlow()

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId) = clockNextChange(now, zone)

    override fun samples() = linkedMapOf(
        "full" to ClockData(
            true, "Friday", "still awake?", "same honestly",
            listOf(ZoneRow("Asia/Tokyo", "Tokyo"), ZoneRow("America/Argentina/Buenos_Aires", "Buenos Aires")),
        ),
        "empty" to ClockData(false, "Friday", "good morning,", "sunshine", emptyList()),
    )

    @Composable
    override fun Face(data: ClockData, box: FaceBox, theme: WidgetTheme) = ClockFace(data, box, theme)
}

class ClockGlance : UmGlanceWidget(ClockWidget)

class ClockReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ClockGlance()
}
