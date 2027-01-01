package me.undistracted.widgets.events

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object EventsWidget : SlotSpec("events")

class EventsGlance : UmGlanceWidget(EventsWidget)

class EventsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = EventsGlance()
}
