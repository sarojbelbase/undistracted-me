package me.undistracted.data

/** Something fetched from outside. The one shared job runs those that are due. */
interface Refresher {
    val key: String
    suspend fun isDue(now: Long): Boolean
    suspend fun refresh()
}
