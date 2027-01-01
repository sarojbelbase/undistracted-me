package me.undistracted.app.occasions

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object OccasionsEntry : FeatureEntry {
    override val id = "occasions"
    override val title = R.string.occasions_title
    override val icon = UmIcons.BalloonFill
}
