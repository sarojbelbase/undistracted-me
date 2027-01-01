package me.undistracted.widgets.stock

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object StockWidget : SlotSpec("stock")

class StockGlance : UmGlanceWidget(StockWidget)

class StockReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = StockGlance()
}
