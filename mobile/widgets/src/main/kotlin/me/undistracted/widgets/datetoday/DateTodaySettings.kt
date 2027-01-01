package me.undistracted.widgets.datetoday

import androidx.compose.runtime.Composable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.widgets.core.CalendarRow
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.WidgetPanel

/** The calendar of the date. The key is older than the choice: it keeps "en" and "ne". */
object DateTodayPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val stored = (scope.settings["language"] as? JsonPrimitive)?.content ?: "system"
        CalendarRow(stored, "en" to "ne") { scope.set("language", JsonPrimitive(it)) }
    }
}
