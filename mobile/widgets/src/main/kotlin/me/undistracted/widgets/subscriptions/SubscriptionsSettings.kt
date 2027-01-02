package me.undistracted.widgets.subscriptions

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.launch
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.design.ui.UmOption
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.SettingsWrites
import me.undistracted.widgets.core.WidgetPanel

/**
 * The one choice of the extension's settings. It is kept with the subscriptions (`sm`), not with
 * the widget, so it counts for every widget and for the computer.
 */
object SubscriptionsPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val repo = scope.ws.subscriptions
        val flow = remember(repo) { repo.showMonthlyTotal() }
        val total by produceState<Boolean?>(null, flow) { flow.collect { value = it } }
        SegmentedRow(
            stringResource(R.string.w_subscriptions_smallest),
            stringResource(R.string.w_subscriptions_smallest_hint),
            listOf(
                UmOption(true, stringResource(R.string.w_subscriptions_total)),
                UmOption(false, stringResource(R.string.w_subscriptions_next)),
            ),
            total ?: return,
        ) { SettingsWrites.launch { repo.setShowMonthlyTotal(it) } }
    }
}
