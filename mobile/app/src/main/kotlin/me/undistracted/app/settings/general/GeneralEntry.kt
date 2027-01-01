package me.undistracted.app.settings.general

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R

@Serializable
data object GeneralKey : NavKey

object GeneralEntry : FeatureEntry {
    override val id = "general"
    override val title = R.string.general_title
    override val icon = R.drawable.ic_gear_fill
    override val place = Place.Settings
    override val start: NavKey = GeneralKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<GeneralKey> { GeneralRoute(nav::back) }
    }
}
