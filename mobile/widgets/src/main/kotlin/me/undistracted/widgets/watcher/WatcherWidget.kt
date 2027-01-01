package me.undistracted.widgets.watcher

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object WatcherWidget : SlotSpec("watcher")

class WatcherGlance : UmGlanceWidget(WatcherWidget)

class WatcherReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = WatcherGlance()
}
