package me.undistracted.widgets.progress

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
import me.undistracted.model.clock.getProgress
import me.undistracted.model.clock.progressNextChange
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec
import me.undistracted.widgets.datetoday.nepali

/** [label] is the period's name, [subtitle] the date it runs in. */
@Serializable
data class ProgressData(val percentage: Int, val dots: Int, val label: String, val subtitle: String?)

object ProgressWidget : WidgetSpec<ProgressData> {
    override val type = "progress"
    override val panel = ProgressPanel
    override val serializer = ProgressData.serializer()

    private suspend fun period(ws: Workspace, key: WidgetKey) =
        (ws.settings.widget(key.instanceId).first()["period"] as? JsonPrimitive)?.content ?: "day"

    private suspend fun calendar(ws: Workspace, key: WidgetKey) = if (nepali(ws, key, "calendar")) "bs" else "ad"

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): ProgressData {
        val p = getProgress(period(ws, key), calendar(ws, key), now, zone)
        return ProgressData(p.percentage, p.filledDots, p.label, p.subtitle)
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = emptyFlow()

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId) =
        progressNextChange(period(ws, key), calendar(ws, key), now, zone)

    override fun samples() = linkedMapOf(
        "full" to ProgressData(20, 5, "Day", "Jan 1"),
        "week" to ProgressData(100, 24, "Week", "Mangsir 28 to Poush 4"),
    )

    @Composable
    override fun Face(data: ProgressData, box: FaceBox, theme: WidgetTheme) = ProgressFace(data, box, theme)
}

class ProgressGlance : UmGlanceWidget(ProgressWidget)

class ProgressReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ProgressGlance()
}
