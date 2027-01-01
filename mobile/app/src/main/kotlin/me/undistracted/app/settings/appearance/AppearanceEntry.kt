package me.undistracted.app.settings.appearance

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons

@Serializable
data object AppearanceKey : NavKey

object AppearanceEntry : FeatureEntry {
    override val id = "appearance"
    override val title = R.string.appearance_title
    override val icon = UmIcons.SunFill
    override val place = Place.Settings
    override val start: NavKey = AppearanceKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<AppearanceKey> { AppearanceRoute(nav::back) }
    }
}
