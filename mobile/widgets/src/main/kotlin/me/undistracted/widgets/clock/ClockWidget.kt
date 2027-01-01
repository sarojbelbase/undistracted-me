package me.undistracted.widgets.clock

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object ClockWidget : SlotSpec("clock")

class ClockGlance : UmGlanceWidget(ClockWidget)

class ClockReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ClockGlance()
}
