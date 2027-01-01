package me.undistracted.app.bookmark

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object BookmarkEntry : FeatureEntry {
    override val id = "bookmark"
    override val title = R.string.bookmark_title
    override val icon = UmIcons.BookmarkStarFill
}
