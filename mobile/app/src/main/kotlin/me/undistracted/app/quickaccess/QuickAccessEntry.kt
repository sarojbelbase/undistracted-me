package me.undistracted.app.quickaccess

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object QuickAccessEntry : FeatureEntry {
    override val id = "quickAccess"
    override val title = R.string.quickaccess_title
    override val icon = UmIcons.Grid3x3GapFill
}
