package me.undistracted.app.events

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object EventsEntry : FeatureEntry {
    override val id = "events"
    override val title = R.string.events_title
    override val icon = UmIcons.CalendarEventFill
}
