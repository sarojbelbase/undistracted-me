package me.undistracted.widgets.rss

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object RssWidget : SlotSpec("rss")

class RssGlance : UmGlanceWidget(RssWidget)

class RssReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = RssGlance()
}
