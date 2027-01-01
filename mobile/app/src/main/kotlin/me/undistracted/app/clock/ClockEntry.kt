package me.undistracted.app.clock

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object ClockEntry : FeatureEntry {
    override val id = "clock"
    override val title = R.string.clock_title
    override val icon = UmIcons.ClockFill
}
