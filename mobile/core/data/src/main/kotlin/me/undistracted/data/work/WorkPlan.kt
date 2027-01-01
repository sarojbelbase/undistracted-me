package me.undistracted.data.work

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

private const val REFRESH = "um-refresh"
private const val EDIT_SYNC = "um-edit-sync"
private const val EDIT_DELAY_S = 10L

/** The two jobs of the app. There is never a second one of either. */
class WorkPlan(context: Context) {
    private val context = context.applicationContext
    private val work get() = WorkManager.getInstance(context)

    /** The shared job every [minutes], `null` for off. Safe to call at every start. */
    fun apply(minutes: Int?) {
        if (minutes == null) {
            work.cancelUniqueWork(REFRESH)
            return
        }
        val request = PeriodicWorkRequestBuilder<RefreshWorker>(minutes.toLong(), TimeUnit.MINUTES)
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .setRequiresBatteryNotLow(true)
                    .build(),
            )
            .build()
        // UPDATE keeps the time of the next run.
        work.enqueueUniquePeriodicWork(REFRESH, ExistingPeriodicWorkPolicy.UPDATE, request)
    }

    /**
     * Send edits in 10 s. A new edit starts the wait again. A job that is sending is left to
     * end, and one more waits behind it.
     */
    fun editSync() {
        val request = OneTimeWorkRequestBuilder<EditSyncWorker>()
            .setInitialDelay(EDIT_DELAY_S, TimeUnit.SECONDS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        val jobs = work.getWorkInfosForUniqueWork(EDIT_SYNC)
        jobs.addListener(
            {
                val states = jobs.get().map { it.state }
                val running = WorkInfo.State.RUNNING in states
                // The one that waits already takes this edit too.
                if (!running || WorkInfo.State.BLOCKED !in states) {
                    val policy = if (running) ExistingWorkPolicy.APPEND_OR_REPLACE else ExistingWorkPolicy.REPLACE
                    work.enqueueUniqueWork(EDIT_SYNC, policy, request)
                }
            },
            Runnable::run,
        )
    }
}
