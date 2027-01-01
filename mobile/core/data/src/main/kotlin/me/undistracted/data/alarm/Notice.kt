package me.undistracted.data.alarm

import java.time.ZoneId
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.store.Workspace

/** Something to tell at the time [at]. A [key] is shown once. */
data class Notice(val key: String, val type: String, val at: Long, val exact: Boolean, val params: JsonObject)

/** Where notices of one [type] come from. */
interface NoticeSource {
    val type: String
    suspend fun next(ws: Workspace, now: Long, zone: ZoneId): Notice?
}
