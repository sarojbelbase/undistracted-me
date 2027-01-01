package me.undistracted.widgets.core

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The launcher placed a widget we asked for. Not exported. */
class PinnedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
    }
}
