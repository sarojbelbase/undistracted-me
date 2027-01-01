package me.undistracted.app.settings.accounts

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.design.UmIcons

@Serializable
data object AccountsKey : NavKey

object AccountsEntry : FeatureEntry {
    override val id = "accounts"
    override val title = R.string.accounts_title
    override val icon = UmIcons.PeopleFill
    override val place = Place.Settings
    override val start: NavKey = AccountsKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<AccountsKey> { AccountsRoute(nav::back) }
    }
}
