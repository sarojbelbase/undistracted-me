package me.undistracted.app.settings.widgets

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons

@Serializable
data object BatteryKey : NavKey

object BatteryEntry : FeatureEntry {
    override val id = "battery"
    override val title = R.string.battery_title
    override val icon = UmIcons.LightningChargeFill
    override val place = Place.Hidden
    override val start: NavKey = BatteryKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<BatteryKey> { }
    }
}
