package me.undistracted.widgets.calendar

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object CalendarWidget : SlotSpec("calendar")

class CalendarGlance : UmGlanceWidget(CalendarWidget)

class CalendarReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = CalendarGlance()
}
