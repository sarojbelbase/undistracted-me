package me.undistracted.app.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.Flow
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.R
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmEmpty

@Composable
internal fun TodayScreen(features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav) {
    val cards = features.mapNotNull { it.today }.sortedBy { it.rank }
    PlaceScreen(R.string.tab_today) {
        if (cards.isEmpty()) {
            UmEmpty(stringResource(R.string.today_empty), icon = UmIcons.HouseFill)
        } else {
            // Opened only when there is a card to fill.
            val flow = remember { workspace() }
            val ws by flow.collectAsStateWithLifecycle(null)
            ws?.let { open ->
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    cards.forEach { it.content(open, nav) }
                }
            }
        }
    }
}
