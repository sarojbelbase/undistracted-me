package me.undistracted.widgets.progress

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object ProgressWidget : SlotSpec("progress")

class ProgressGlance : UmGlanceWidget(ProgressWidget)

class ProgressReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ProgressGlance()
}
