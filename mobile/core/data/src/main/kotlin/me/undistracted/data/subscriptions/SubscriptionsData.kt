package me.undistracted.data.subscriptions

import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.store.Workspace

/** A slot: its feature task fills it. */
object SubscriptionsData : FeatureData {
    override fun refreshers(ws: Workspace): List<Refresher> = emptyList()
    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
