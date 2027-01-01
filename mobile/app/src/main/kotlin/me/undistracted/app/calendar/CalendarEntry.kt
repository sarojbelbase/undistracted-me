package me.undistracted.app.calendar

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object CalendarEntry : FeatureEntry {
    override val id = "calendar"
    override val title = R.string.calendar_title
    override val icon = UmIcons.Calendar3
}
