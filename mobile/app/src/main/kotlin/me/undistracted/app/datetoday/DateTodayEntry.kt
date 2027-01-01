package me.undistracted.app.datetoday

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object DateTodayEntry : FeatureEntry {
    override val id = "dateToday"
    override val title = R.string.datetoday_title
    override val icon = UmIcons.CalendarDateFill
}
