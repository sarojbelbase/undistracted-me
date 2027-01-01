package me.undistracted.app.pomodoro

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object PomodoroEntry : FeatureEntry {
    override val id = "pomodoro"
    override val title = R.string.pomodoro_title
    override val icon = UmIcons.StopwatchFill
}
