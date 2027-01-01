package me.undistracted.data.events

import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace

object EventsData : FeatureData {
    private class Net(val api: ApiClient, val tokens: GoogleTokens, val now: () -> Long)

    @Volatile private var net: Net? = null

    /** The app hands over what Google events are fetched with, once at start. */
    fun connect(api: ApiClient, tokens: GoogleTokens, now: () -> Long) {
        net = Net(api, tokens, now)
    }

    override fun refreshers(ws: Workspace): List<Refresher> =
        listOfNotNull(net?.let { GoogleCalendarRefresher(ws, it.api, it.tokens, it.now) })

    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
