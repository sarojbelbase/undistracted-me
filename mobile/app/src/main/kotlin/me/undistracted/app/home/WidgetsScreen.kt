package me.undistracted.app.home

import androidx.compose.runtime.Composable
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** The Widget place. Its list comes with the widgets. */
@Composable
internal fun WidgetsScreen() {
    EmptyPlace(R.string.tab_widgets, R.string.widgets_empty, R.string.widgets_empty_text, UmIcons.GridFill)
}
