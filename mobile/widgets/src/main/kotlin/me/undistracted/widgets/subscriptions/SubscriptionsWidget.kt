package me.undistracted.widgets.subscriptions

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object SubscriptionsWidget : SlotSpec("subscriptions")

class SubscriptionsGlance : UmGlanceWidget(SubscriptionsWidget)

class SubscriptionsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = SubscriptionsGlance()
}
