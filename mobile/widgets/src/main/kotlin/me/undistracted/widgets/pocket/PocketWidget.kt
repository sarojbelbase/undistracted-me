package me.undistracted.widgets.pocket

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object PocketWidget : SlotSpec("pocket")

class PocketGlance : UmGlanceWidget(PocketWidget)

class PocketReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = PocketGlance()
}
