package me.undistracted.widgets.core

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * The one alarm that redraws widgets when they change by themselves. It does not wake the
 * phone and is not exact: a widget is seen only when the phone is awake.
 */
internal object NextChangeScheduler {
    /** At [at], `null` for none. A new time takes the place of the old one. */
    fun set(context: Context, at: Long?) {
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        val ring = PendingIntent.getBroadcast(
            context,
            0,
            Intent(context, WidgetTimeReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        if (at == null) alarms.cancel(ring) else alarms.set(AlarmManager.RTC, at, ring)
    }
}

/**
 * The alarm above and what makes it wrong: a start of the phone, an update of the app and a
 * change of the clock, the time zone or the date. Widgets are drawn and the alarm set again.
 */
class WidgetTimeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val pusher = WidgetPusher.of(context) ?: return
        val result = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            try {
                pusher.flush()
                // Flush does not wait for the alarm, and the process may go after this.
                pusher.arm()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Um", "widgets not drawn again: ${e.javaClass.name}")
            } finally {
                result?.finish()
            }
        }
    }
}
