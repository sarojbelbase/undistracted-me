package me.undistracted.app.home

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.navigation3.runtime.NavKey
import me.undistracted.app.FeatureEntry
import me.undistracted.app.LocalBeside
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmRow

@Composable
internal fun RecordsScreen(features: List<FeatureEntry>, nav: Nav, open: NavKey?) = FeatureList(
    R.string.tab_records, R.string.records_empty, R.string.records_empty_text, UmIcons.Folder2,
    features.filter { it.place == Place.Records }, nav, open,
)

@Composable
internal fun SettingsScreen(features: List<FeatureEntry>, nav: Nav, open: NavKey?) = FeatureList(
    R.string.tab_settings, R.string.settings_empty, R.string.settings_empty_text, R.drawable.ic_gear_fill,
    features.filter { it.place == Place.Settings }, nav, open,
)

@Composable
private fun FeatureList(title: Int, empty: Int, text: Int, icon: Int, features: List<FeatureEntry>, nav: Nav, open: NavKey?) {
    if (features.isEmpty()) {
        EmptyPlace(title, empty, text, icon)
        return
    }
    val beside = LocalBeside.current
    PlaceScreen(title) {
        features.forEach { feature ->
            UmRow(
                stringResource(feature.title),
                icon = feature.icon,
                onClick = feature.start?.let { start -> { if (start != open) nav.open(start) } },
                // A widget opens the same screen with its own profile.
                selected = beside && open != null && feature.start?.javaClass == open.javaClass,
            )
            UmDivider(seed = feature.id)
        }
    }
}
