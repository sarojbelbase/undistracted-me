package me.undistracted.widgets.datetoday

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object DateTodayWidget : SlotSpec("dateToday")

class DateTodayGlance : UmGlanceWidget(DateTodayWidget)

class DateTodayReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = DateTodayGlance()
}
