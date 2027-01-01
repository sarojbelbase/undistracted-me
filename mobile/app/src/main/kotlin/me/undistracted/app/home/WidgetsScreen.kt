package me.undistracted.app.home

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import me.undistracted.app.FeatureEntry
import me.undistracted.app.LocalBeside
import me.undistracted.app.Nav
import me.undistracted.app.widgetplace.AppPlaceData
import me.undistracted.app.widgetplace.WidgetPageKey
import me.undistracted.app.widgetplace.WidgetPlaceRoute
import me.undistracted.data.store.Workspace

/** From 600 dp the place is a list beside the page it opened. */
internal const val WIDGET_PLACE_HAS_CARDS = true

/** The Widget place. [open] is the page shown beside it. */
@Composable
internal fun WidgetsScreen(features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav, open: NavKey?) {
    val context = LocalContext.current
    val data = remember(context) { AppPlaceData(context) }
    val beside = LocalBeside.current
    val shown = (open as? WidgetPageKey).takeIf { beside }
    WidgetPlaceRoute(data, shown) { type, appWidgetId ->
        val next = WidgetPageKey(type, appWidgetId)
        if (next != shown) {
            // Beside the list one page takes the place of the other.
            if (shown != null) nav.back()
            nav.open(next)
        }
    }
}
