package me.undistracted.data.calendar

import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace

object CalendarData : FeatureData {
    private class Net(val api: ApiClient, val now: () -> Long)

    @Volatile private var net: Net? = null

    /** The app hands over what holidays are fetched with, once at start. */
    fun connect(api: ApiClient, now: () -> Long) {
        net = Net(api, now)
    }

    override fun refreshers(ws: Workspace): List<Refresher> =
        listOfNotNull(net?.let { HolidaysRefresher(ws, it.api, it.now) })

    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
