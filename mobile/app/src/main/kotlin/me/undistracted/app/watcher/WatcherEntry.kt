package me.undistracted.app.watcher

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object WatcherEntry : FeatureEntry {
    override val id = "watcher"
    override val title = R.string.watcher_title
    override val icon = UmIcons.WatcherIcon
}
