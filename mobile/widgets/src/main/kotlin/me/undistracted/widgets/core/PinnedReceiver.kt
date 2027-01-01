package me.undistracted.widgets.core

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** The launcher placed a widget we asked for. Not exported. */
class PinnedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        val pending = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            try {
                WidgetPins.accept(app, intent)
            } catch (e: Exception) {
                Log.w("Um", "placed widget not set up: ${e.javaClass.name}")
            } finally {
                pending?.finish()
            }
        }
    }

    internal companion object {
        const val TYPE = "type"
        const val PROFILE = "profile"
        const val INSTANCE = "instance"
        const val LOCAL = "local"
    }
}
