package me.undistracted.widgets.quickaccess

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import me.undistracted.design.UmTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.WidgetPanel

/** Nothing to choose. It says why this is not Top sites. */
object BookmarksPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        Text(stringResource(R.string.w_quickaccess_why), style = UmTheme.type.caption)
    }
}
