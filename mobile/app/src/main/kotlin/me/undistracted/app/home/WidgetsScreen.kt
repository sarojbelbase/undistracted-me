package me.undistracted.app.home

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.R
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons

/** Set to true with the first cards: from 600 dp the place is then a list beside the page it opened. */
internal const val WIDGET_PLACE_HAS_CARDS = false

/** The Widget place. Its list comes with the widgets. [open] is the page shown beside it. */
@Composable
internal fun WidgetsScreen(features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav, open: NavKey?) {
    EmptyPlace(R.string.tab_widgets, R.string.widgets_empty, R.string.widgets_empty_text, UmIcons.GridFill)
}
