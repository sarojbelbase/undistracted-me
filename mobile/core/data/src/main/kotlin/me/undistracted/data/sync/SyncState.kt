package me.undistracted.data.sync

import me.undistracted.data.Problem

/** Sync of the profile in use. [on] is false when it has no account. */
data class SyncState(
    val on: Boolean = false,
    val syncing: Boolean = false,
    /** When a round last ended well, in ms. */
    val lastAt: Long? = null,
    val problem: Problem? = null,
) {
    /** The first round of this account is still to come. */
    val joining get() = on && lastAt == null && problem == null
}
