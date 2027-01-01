package me.undistracted.widgets.occasions

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object OccasionsWidget : SlotSpec("occasions")

class OccasionsGlance : UmGlanceWidget(OccasionsWidget)

class OccasionsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = OccasionsGlance()
}
