package me.undistracted.widgets.core

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * The settings of one widget: its own rows, Color and the rows of this phone. [appWidgetId] is
 * `null` for a widget that is not placed. It takes the width it is given and the height of
 * its rows: the caller scrolls and pads. [openFeature] gets a feature id and an item.
 */
@Composable
fun WidgetSettingsPage(
    type: String,
    appWidgetId: Int?,
    source: SettingsSource,
    openFeature: (String, String?) -> Unit,
    changeStyle: () -> Unit,
    modifier: Modifier = Modifier,
) {
}
