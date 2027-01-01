package me.undistracted.widgets.progress

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.ui.UmOption
import me.undistracted.widgets.R
import me.undistracted.widgets.core.CalendarRow
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.WidgetPanel

/** What fills up and the calendar it goes by. */
object ProgressPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        fun stored(field: String, other: String) = (scope.settings[field] as? JsonPrimitive)?.content ?: other
        SegmentedRow(
            stringResource(R.string.w_progress_period),
            stringResource(R.string.w_progress_period_hint),
            listOf(
                UmOption("day", stringResource(R.string.w_progress_day)),
                UmOption("week", stringResource(R.string.w_progress_week)),
                UmOption("month", stringResource(R.string.w_progress_month)),
                UmOption("year", stringResource(R.string.w_progress_year)),
            ),
            stored("period", "day"),
        ) { scope.set("period", JsonPrimitive(it)) }
        CalendarRow(stored("calendar", "system"), "ad" to "bs") { scope.set("calendar", JsonPrimitive(it)) }
    }
}
