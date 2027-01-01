package me.undistracted.widgets.core

import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.store.BindingDao

/** The app's [WidgetSource]. */
class RepoWidgetSource(
    private val dao: () -> BindingDao,
    private val repo: () -> ProfileRepo,
) : WidgetSource {
    override fun bindings() = dao()
    override suspend fun profile() = repo().current().id
    override suspend fun profiles() = repo().list()
    override suspend fun workspace(profileId: String) =
        if (repo().get(profileId) == null) null else repo().workspace(profileId)
}
