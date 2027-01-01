package me.undistracted.widgets.pomodoro

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object PomodoroWidget : SlotSpec("pomodoro")

class PomodoroGlance : UmGlanceWidget(PomodoroWidget)

class PomodoroReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = PomodoroGlance()
}
