package me.undistracted.data.occasions

import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace

/** What special days need from outside: the contacts of Google. */
object OccasionsData : FeatureData {
    private class Net(val api: () -> ApiClient, val tokens: () -> GoogleTokens, val now: () -> Long)

    @Volatile private var net: Net? = null

    /** The app says once at start how contacts are fetched. Nothing is made until they are. */
    fun connect(api: () -> ApiClient, tokens: () -> GoogleTokens, now: () -> Long) {
        net = Net(api, tokens, now)
    }

    override fun refreshers(ws: Workspace): List<Refresher> =
        listOfNotNull(net?.let { ContactsRefresher(ws, it.api(), it.tokens(), it.now) })

    /** Reads the contacts when they are a day old, for the screen that shows them. Never asks anything. */
    suspend fun refreshIfDue(ws: Workspace) {
        val now = net?.now?.invoke() ?: return
        refreshers(ws).filter { it.isDue(now) }.forEach { runCatching { it.refresh() } }
    }

    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
