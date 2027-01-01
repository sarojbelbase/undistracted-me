package me.undistracted.app.dailys

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object DailysEntry : FeatureEntry {
    override val id = "dailys"
    override val title = R.string.dailys_title
    override val icon = UmIcons.ChatLeftQuoteFill
}
