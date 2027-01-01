package me.undistracted.app

import me.undistracted.app.settings.synccheck.SyncCheckEntry

/** Pages of the debug build only. */
internal fun debugFeatures(): List<FeatureEntry> = listOf(SyncCheckEntry)
