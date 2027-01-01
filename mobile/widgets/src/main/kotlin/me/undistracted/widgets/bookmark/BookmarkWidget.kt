package me.undistracted.widgets.bookmark

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object BookmarkWidget : SlotSpec("bookmark")

class BookmarkGlance : UmGlanceWidget(BookmarkWidget)

class BookmarkReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = BookmarkGlance()
}
