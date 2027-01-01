package me.undistracted.widgets.weather

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object WeatherWidget : SlotSpec("weather")

class WeatherGlance : UmGlanceWidget(WeatherWidget)

class WeatherReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = WeatherGlance()
}
