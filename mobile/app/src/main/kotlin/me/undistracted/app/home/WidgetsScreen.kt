package me.undistracted.app.home

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmEmpty

/** The Widget place. Its list comes with the widgets. */
@Composable
internal fun WidgetsScreen() {
    PlaceScreen(R.string.tab_widgets) {
        UmEmpty(stringResource(R.string.widgets_empty), icon = UmIcons.GridFill)
    }
}
