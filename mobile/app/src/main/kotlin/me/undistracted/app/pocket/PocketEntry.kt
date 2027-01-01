package me.undistracted.app.pocket

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object PocketEntry : FeatureEntry {
    override val id = "pocket"
    override val title = R.string.pocket_title
    override val icon = UmIcons.PocketIcon
}
