package me.undistracted.app.tasks

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object TasksEntry : FeatureEntry {
    override val id = "tasks"
    override val title = R.string.tasks_title
    override val icon = UmIcons.CheckCircleFill
}
