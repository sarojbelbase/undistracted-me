package me.undistracted.widgets.dailys

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.ui.UmOption
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.WidgetPanel

/** What the card reads out. "Change by itself" has no row on a phone, its value is kept. */
object DailysPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val stored = (scope.settings["mode"] as? JsonPrimitive)?.content
        SegmentedRow(
            stringResource(R.string.w_dailys_show),
            stringResource(R.string.w_dailys_show_hint),
            listOf(
                UmOption("quote", stringResource(R.string.w_dailys_quote)),
                UmOption("joke", stringResource(R.string.w_dailys_joke)),
                UmOption("fact", stringResource(R.string.w_dailys_fact)),
            ),
            if (stored == "joke" || stored == "fact") stored else "quote",
        ) { scope.set("mode", JsonPrimitive(it)) }
    }
}
