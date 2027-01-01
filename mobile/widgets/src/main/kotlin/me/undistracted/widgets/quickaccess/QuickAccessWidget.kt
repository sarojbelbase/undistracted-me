package me.undistracted.widgets.quickaccess

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object QuickAccessWidget : SlotSpec("quickAccess")

class QuickAccessGlance : UmGlanceWidget(QuickAccessWidget)

class QuickAccessReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = QuickAccessGlance()
}
