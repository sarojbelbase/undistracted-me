package me.undistracted.app.home

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmRow

@Composable
internal fun RecordsScreen(features: List<FeatureEntry>, nav: Nav) =
    FeatureList(R.string.tab_records, R.string.records_empty, UmIcons.Folder2, features.filter { it.place == Place.Records }, nav)

@Composable
internal fun SettingsScreen(features: List<FeatureEntry>, nav: Nav) =
    FeatureList(R.string.tab_settings, R.string.settings_empty, R.drawable.ic_gear_fill, features.filter { it.place == Place.Settings }, nav)

@Composable
private fun FeatureList(title: Int, empty: Int, icon: Int, features: List<FeatureEntry>, nav: Nav) {
    PlaceScreen(title) {
        if (features.isEmpty()) UmEmpty(stringResource(empty), icon = icon)
        features.forEach { feature ->
            UmRow(
                stringResource(feature.title),
                icon = feature.icon,
                onClick = feature.start?.let { { nav.open(it) } },
            )
            UmDivider(seed = feature.id)
        }
    }
}
