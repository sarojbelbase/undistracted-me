package me.undistracted.data.tasks

import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace

object TasksData : FeatureData {
    private class Net(
        val api: () -> ApiClient,
        val tokens: () -> GoogleTokens,
        val now: () -> Long,
        val signedIn: suspend (profileId: String) -> Boolean,
    )

    @Volatile private var net: Net? = null

    /** The app says once at start how Google tasks are fetched. Nothing is made until they are. */
    fun connect(
        api: () -> ApiClient,
        tokens: () -> GoogleTokens,
        now: () -> Long,
        signedIn: suspend (profileId: String) -> Boolean = { true },
    ) {
        net = Net(api, tokens, now, signedIn)
    }

    /** `false` when the profile has no account, so nothing of Google is to be shown. */
    suspend fun signedIn(profileId: String): Boolean = net?.signedIn?.invoke(profileId) ?: false

    /** The Google tasks of [ws], one for each workspace. `null` before [connect]. */
    fun google(ws: Workspace): GoogleTasks? = net?.let { net ->
        ws.repo(GoogleTasks::class) { GoogleTasks(it, net.api(), net.tokens(), net.now) }
    }

    override fun refreshers(ws: Workspace): List<Refresher> = listOfNotNull(google(ws))

    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
