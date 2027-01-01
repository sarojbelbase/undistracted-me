package me.undistracted.data.work

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull
import me.undistracted.data.Problem
import me.undistracted.data.Refresher

/** What the jobs work with. */
class Background(
    val sync: suspend (profileId: String) -> Problem?,
    /** The profiles with a placed widget. */
    val shown: suspend () -> Collection<String>,
    /** The profiles with edits to send. */
    val unsent: suspend () -> Collection<String>,
    /** Those of all that placed widgets need. */
    val refreshers: suspend () -> List<Refresher>,
    val now: () -> Long,
    /** Draws what the work changed, before its process may stop. */
    val flush: suspend () -> Unit = {},
)

/** The `Application` is one of these, so the jobs find their parts. */
interface WorkHost {
    val background: Background
}

internal fun CoroutineWorker.background() = (applicationContext as WorkHost).background

private val LIMIT = 2.minutes

/** Who goes first when time is short. The others follow as they come. */
private val ORDER = listOf("calendar", "tasks", "weather", "stocks", "news")

/** Sync, then what is due. What is finished at 2 minutes stays. */
suspend fun Background.refresh() {
    withTimeoutOrNull(LIMIT) {
        for (id in shown()) sync(id)
        val inOrder = refreshers().sortedBy { ORDER.indexOf(it.key).takeIf { at -> at >= 0 } ?: ORDER.size }
        for (refresher in inOrder) {
            try {
                if (refresher.isDue(now())) refresher.refresh()
            } catch (_: Exception) {
                // One that fails does not stop the next. It is still due at the next run.
                currentCoroutineContext().ensureActive()
            }
        }
    }
    flush()
}

/** The one shared job. */
class RefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        background().refresh()
        return Result.success()
    }
}
