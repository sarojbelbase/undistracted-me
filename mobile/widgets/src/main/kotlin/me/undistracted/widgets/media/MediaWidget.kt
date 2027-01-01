package me.undistracted.widgets.media

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object MediaWidget : SlotSpec("media")

class MediaGlance : UmGlanceWidget(MediaWidget)

class MediaReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = MediaGlance()
}
