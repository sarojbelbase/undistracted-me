package me.undistracted.app.home

import androidx.compose.runtime.Composable
import kotlinx.coroutines.flow.Flow
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.R
import me.undistracted.data.store.Workspace

/** Its title only, until the sheets of the features' [me.undistracted.app.Glance] are drawn. */
@Composable
internal fun TodayScreen(features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav) {
    PlaceScreen(R.string.tab_today) {}
}
