package me.undistracted.data.work

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.Configuration
import androidx.work.ListenableWorker
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.testing.SynchronousExecutor
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import me.undistracted.data.Problem
import me.undistracted.data.Refresher
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

class HostApp : Application(), WorkHost {
    override lateinit var background: Background
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = HostApp::class)
class WorkTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val done = mutableListOf<String>()
    private var answer: Problem? = null

    @Before
    fun start() {
        WorkManagerTestInitHelper.initializeTestWorkManager(
            context, Configuration.Builder().setExecutor(SynchronousExecutor()).build(),
        )
        host()
    }

    private fun host(refreshers: List<Refresher> = emptyList()) {
        (context as HostApp).background = Background(
            sync = { done += "sync $it"; answer },
            shown = { listOf("work", "home") },
            unsent = { listOf("home") },
            refreshers = { refreshers },
            now = { 0 },
        )
    }

    private fun refresher(name: String, due: Boolean = true, run: suspend () -> Unit = {}) = object : Refresher {
        override val key = name
        override suspend fun isDue(now: Long) = due
        override suspend fun refresh() {
            run()
            done += name
        }
    }

    private fun jobs(name: String) = WorkManager.getInstance(context).getWorkInfosForUniqueWork(name).get()
        .filter { !it.state.isFinished }

    private suspend inline fun <reified T : androidx.work.CoroutineWorker> run(attempt: Int = 0): ListenableWorker.Result =
        TestListenableWorkerBuilder<T>(context).setRunAttemptCount(attempt).build().doWork()

    @Test
    fun `one periodic job after 5 starts, off cancels it`() {
        val plan = WorkPlan(context)
        repeat(5) { plan.apply(60) }
        val job = jobs("um-refresh").single()
        assertEquals(60.minutes.inWholeMilliseconds, job.periodicityInfo!!.repeatIntervalMillis)
        assertEquals(NetworkType.CONNECTED, job.constraints.requiredNetworkType)
        assertTrue(job.constraints.requiresBatteryNotLow())
        plan.apply(180)
        assertEquals(180.minutes.inWholeMilliseconds, jobs("um-refresh").single().periodicityInfo!!.repeatIntervalMillis)
        plan.apply(null)
        assertTrue(jobs("um-refresh").isEmpty())
    }

    @Test
    fun `a new edit replaces the edit job`() {
        val plan = WorkPlan(context)
        plan.editSync()
        val first = jobs("um-edit-sync").single()
        plan.editSync()
        val second = jobs("um-edit-sync").single()
        assertTrue(first.id != second.id)
        assertEquals(10_000, second.initialDelayMillis)
        assertEquals(NetworkType.CONNECTED, second.constraints.requiredNetworkType)
        assertEquals(WorkInfo.State.ENQUEUED, second.state)
    }

    @Test
    fun `an edit while the job sends does not cancel it`() {
        val gate = CompletableDeferred<Unit>()
        (context as HostApp).background = Background(
            sync = { gate.await(); done += "sent"; null },
            shown = { emptyList() },
            unsent = { listOf("home") },
            refreshers = { emptyList() },
            now = { 0 },
        )
        val plan = WorkPlan(context)
        plan.editSync()
        val first = jobs("um-edit-sync").single().id
        val driver = WorkManagerTestInitHelper.getTestDriver(context)!!
        driver.setAllConstraintsMet(first)
        driver.setInitialDelayMet(first)
        assertEquals(WorkInfo.State.RUNNING, jobs("um-edit-sync").single().state)
        plan.editSync()
        plan.editSync()
        val after = jobs("um-edit-sync")
        assertEquals(WorkInfo.State.RUNNING, after.single { it.id == first }.state)
        // One waits behind it, however many edits there were.
        assertEquals(listOf(WorkInfo.State.BLOCKED), after.filter { it.id != first }.map { it.state })
        gate.complete(Unit)
    }

    @Test
    fun `sync first, then what is due, in order, and a failure stops nothing`() = runTest {
        host(
            listOf(
                refresher("watcher"),
                refresher("news") { error("no") },
                refresher("stocks", due = false),
                refresher("weather") { withTimeout(1) { delay(2) } },
                refresher("calendar"),
            ),
        )
        assertEquals(ListenableWorker.Result.success(), run<RefreshWorker>())
        assertEquals(listOf("sync work", "sync home", "calendar", "watcher"), done)
    }

    @Test
    fun `it ends after 2 minutes and keeps what is finished`() = runTest {
        host(listOf(refresher("calendar"), refresher("weather") { delay(10.minutes) }, refresher("news")))
        assertEquals(ListenableWorker.Result.success(), run<RefreshWorker>())
        assertEquals(2.minutes.inWholeMilliseconds, testScheduler.currentTime)
        assertEquals(listOf("sync work", "sync home", "calendar"), done)
    }

    @Test
    fun `the edit job syncs what waits and tries again a few times`() = runTest {
        assertEquals(ListenableWorker.Result.success(), run<EditSyncWorker>())
        assertEquals(listOf("sync home"), done)
        answer = Problem.Offline
        assertEquals(ListenableWorker.Result.retry(), run<EditSyncWorker>())
        assertEquals(ListenableWorker.Result.success(), run<EditSyncWorker>(attempt = 3))
        answer = Problem.SignedOut
        assertEquals(ListenableWorker.Result.success(), run<EditSyncWorker>())
    }
}
