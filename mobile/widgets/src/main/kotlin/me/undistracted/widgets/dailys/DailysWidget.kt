package me.undistracted.widgets.dailys

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object DailysWidget : SlotSpec("dailys")

class DailysGlance : UmGlanceWidget(DailysWidget)

class DailysReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = DailysGlance()
}
