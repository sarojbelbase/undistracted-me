package me.undistracted.app.routines

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object RoutinesEntry : FeatureEntry {
    override val id = "routines"
    override val title = R.string.routines_title
    override val icon = UmIcons.LightningChargeFill
}
