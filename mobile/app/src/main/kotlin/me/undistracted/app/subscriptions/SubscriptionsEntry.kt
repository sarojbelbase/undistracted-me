package me.undistracted.app.subscriptions

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object SubscriptionsEntry : FeatureEntry {
    override val id = "subscriptions"
    override val title = R.string.subscriptions_title
    override val icon = UmIcons.CreditCard2FrontFill
}
