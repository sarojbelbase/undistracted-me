package me.undistracted.app.settings.synccheck

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons

@Serializable
data object SyncCheckKey : NavKey

/** Does the phone see the files of the extension? The first thing to try on a real phone. */
object SyncCheckEntry : FeatureEntry {
    override val id = "synccheck"
    override val title = R.string.synccheck_title
    override val icon = UmIcons.ArrowClockwise
    override val place = Place.Settings
    override val start: NavKey = SyncCheckKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<SyncCheckKey> { SyncCheckRoute(nav::back) }
    }
}
