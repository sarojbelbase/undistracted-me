package me.undistracted.app.settings.notifications

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons

@Serializable
data object NotificationsKey : NavKey

object NotificationsEntry : FeatureEntry {
    override val id = "notifications"
    override val title = R.string.notifications_title
    override val icon = UmIcons.Broadcast
    override val place = Place.Hidden
    override val start: NavKey = NotificationsKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<NotificationsKey> { }
    }
}
