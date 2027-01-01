package me.undistracted.app.rss

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object RssEntry : FeatureEntry {
    override val id = "rss"
    override val title = R.string.rss_title
    override val icon = UmIcons.Rss
}
