package me.undistracted.widgets.expense

import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.core.SlotSpec
import me.undistracted.widgets.core.UmGlanceWidget

/** A slot: its feature task fills it. */
object ExpenseWidget : SlotSpec("expense")

class ExpenseGlance : UmGlanceWidget(ExpenseWidget)

class ExpenseReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ExpenseGlance()
}
