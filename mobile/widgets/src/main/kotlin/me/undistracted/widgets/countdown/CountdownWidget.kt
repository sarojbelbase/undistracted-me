package me.undistracted.widgets.countdown

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object CountdownWidget : SlotSpec("countdown")

class CountdownGlance : UmGlanceWidget(CountdownWidget)

class CountdownReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = CountdownGlance()
}
