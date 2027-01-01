package me.undistracted.app.widgetplace

import androidx.compose.runtime.Composable
import kotlinx.coroutines.flow.Flow
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.data.store.Workspace

@Composable
internal fun WidgetPage(key: WidgetPageKey, features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav) {
}
