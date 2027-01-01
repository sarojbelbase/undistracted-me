package me.undistracted.app.progress

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object ProgressEntry : FeatureEntry {
    override val id = "progress"
    override val title = R.string.progress_title
    override val icon = UmIcons.BarChartFill
}
