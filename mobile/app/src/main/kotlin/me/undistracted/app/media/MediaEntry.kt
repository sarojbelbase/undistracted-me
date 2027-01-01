package me.undistracted.app.media

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object MediaEntry : FeatureEntry {
    override val id = "media"
    override val title = R.string.media_title
    override val icon = UmIcons.MediaIcon
}
