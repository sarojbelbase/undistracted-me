package me.undistracted.app.countdown

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object CountdownEntry : FeatureEntry {
    override val id = "countdown"
    override val title = R.string.countdown_title
    override val icon = UmIcons.HourglassSplit
}
