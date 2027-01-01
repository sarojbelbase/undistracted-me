package me.undistracted.widgets.notes

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object NotesWidget : SlotSpec("notes")

class NotesGlance : UmGlanceWidget(NotesWidget)

class NotesReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = NotesGlance()
}
