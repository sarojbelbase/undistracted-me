package me.undistracted.data.work

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import me.undistracted.data.Problem

private const val TRIES = 3

/** Send the edits of all profiles that have some: one job can stand for several. */
class EditSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val parts = background()
        var again = false
        for (id in parts.unsent()) {
            val problem = parts.sync(id)
            again = again || problem == Problem.Offline || problem == Problem.Failed
        }
        parts.flush()
        return if (again && runAttemptCount < TRIES) Result.retry() else Result.success()
    }
}
