package me.undistracted.app.notes

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object NotesEntry : FeatureEntry {
    override val id = "notes"
    override val title = R.string.notes_title
    override val icon = UmIcons.StickyFill
}
