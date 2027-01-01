package me.undistracted.widgets.tasks

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object TasksWidget : SlotSpec("tasks")

class TasksGlance : UmGlanceWidget(TasksWidget)

class TasksReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = TasksGlance()
}
