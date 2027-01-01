package me.undistracted.data.sync

import java.util.concurrent.CopyOnWriteArraySet
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import me.undistracted.data.Problem
import me.undistracted.sync.SyncError

private const val AFTER_EDIT = 2_500L
private val MAX_WAIT = 10.seconds.inWholeMilliseconds
private val POLL = 60.seconds.inWholeMilliseconds
private val IDLE_POLL = 5.minutes.inWholeMilliseconds
private val IDLE_AFTER = 5.minutes.inWholeMilliseconds
private val MAX_BACKOFF = 15.minutes.inWholeMilliseconds
private val JUST_NOW = 5.seconds.inWholeMilliseconds

/** These need the user: asking Drive again would not help. */
private val NEEDS_USER = setOf(Problem.SignedOut, Problem.NoScope, Problem.Newer)

private fun problemOf(code: String) = when (code) {
    "signed_out" -> Problem.SignedOut
    "no_access" -> Problem.NoScope
    "full" -> Problem.Full
    "offline" -> Problem.Offline
    "newer" -> Problem.Newer
    "legacy_only" -> Problem.LegacyOnly
    else -> Problem.Failed
}

/**
 * When to sync, app/sync/engine.js. A round starts a moment after an edit and while the app is
 * on screen. Off screen nothing waits here: [later] asks the system for a job.
 *
 * One instance for the app.
 */
class SyncEngine(
    private val accounts: SyncAccounts,
    private val scope: CoroutineScope,
    private val now: () -> Long,
    /** Says when the internet is there again. */
    private val online: Flow<Unit>,
    private val later: () -> Unit,
) {
    private class Running(val edits: Long) {
        /** False when the round was stopped before its end. */
        val done = CompletableDeferred<Boolean>()
    }

    private class Lane {
        var edits = 0L
        var running: Running? = null
        var problem: Problem? = null
        var failures = 0
        var endedAt: Long? = null
        var timer: Job? = null
        var firstEditAt: Long? = null

        fun dropTimer() {
            timer?.cancel()
            timer = null
            firstEditAt = null
        }
    }

    /** Guards all that follows and the lanes. */
    private val lock = Any()
    private val lanes = HashMap<String, Lane>()
    private var screen: Job? = null
    private var touchedAt = 0L
    private var woke = false
    private var back = false
    private val wake = Channel<Unit>(Channel.CONFLATED)

    private val before = CopyOnWriteArraySet<suspend () -> Unit>()

    /** Runs [block] before every round, so that what an open editor holds goes along. Call the result to stop. */
    fun beforeRound(block: suspend () -> Unit): () -> Unit {
        before += block
        return { before -= block }
    }

    private val shown = MutableStateFlow(SyncState())
    val state: StateFlow<SyncState> = shown.asStateFlow()

    private fun lane(id: String) = lanes.getOrPut(id) { Lane() }

    /** Something of the user's changed, in [profileId] or in the profile in use. */
    fun edited(profileId: String? = null) {
        scope.launch {
            val id = profileId ?: accounts.current().profileId
            synchronized(lock) { lane(id).edits++ }
            if (accounts.account(id) == null) return@launch
            val onScreen = synchronized(lock) {
                if (screen != null) waitForPause(id)
                screen != null
            }
            if (!onScreen) later()
        }
    }

    private fun waitForPause(id: String) {
        val lane = lane(id)
        val since = lane.firstEditAt ?: now()
        lane.dropTimer()
        lane.firstEditAt = since
        val wait = minOf(AFTER_EDIT, since + MAX_WAIT - now()).coerceAtLeast(0)
        lane.timer = scope.launch {
            delay(wait)
            // The round is not a child of the timer: a new edit must not stop it.
            scope.launch { sync(id) }
        }
    }

    /** Sync the profile in use. [reason] is for the caller's own reading. */
    suspend fun syncNow(reason: String) {
        sync(accounts.current().profileId)
    }

    /**
     * One round of [profileId] and what went wrong with it. Whoever asks while a round runs
     * gets that round, unless something was edited after it began: then one more follows.
     */
    suspend fun sync(profileId: String): Problem? {
        if (accounts.account(profileId) == null) {
            publish(profileId)
            return null
        }
        val wanted = synchronized(lock) { lane(profileId).edits }
        while (true) {
            var mine: Running? = null
            val other = synchronized(lock) {
                val lane = lane(profileId)
                lane.running ?: run {
                    mine = Running(lane.edits)
                    lane.running = mine
                    // This round takes along what the timer waits for.
                    lane.dropTimer()
                    null
                }
            }
            if (other == null) return round(profileId, mine!!)
            if (other.done.await() && other.edits >= wanted) return synchronized(lock) { lane(profileId).problem }
        }
    }

    private suspend fun round(id: String, mine: Running): Problem? {
        var finished = false
        var problem: Problem? = null
        try {
            publish(id)
            for (block in before) {
                try {
                    block()
                } catch (_: Exception) {
                    // The round still runs. Stopped from outside goes on up.
                    currentCoroutineContext().ensureActive()
                }
            }
            try {
                accounts.round(id)
            } catch (e: SyncError) {
                problem = problemOf(e.code)
            } catch (_: Exception) {
                // Stopped from outside goes on up. Anything else, a time limit too, is a failure.
                currentCoroutineContext().ensureActive()
                problem = Problem.Failed
            }
            finished = true
        } finally {
            synchronized(lock) {
                val lane = lane(id)
                lane.running = null
                if (finished) {
                    lane.problem = problem
                    lane.failures = if (problem == null) 0 else lane.failures + 1
                    lane.endedAt = now()
                }
            }
            mine.done.complete(finished)
            withContext(NonCancellable) { publish(id) }
            wake.trySend(Unit)
        }
        return problem
    }

    private suspend fun publish(id: String) {
        val current = accounts.current()
        if (current.profileId != id) return
        val lastAt = accounts.lastAt(id)
        synchronized(lock) {
            val lane = lane(id)
            shown.value = SyncState(current.email != null, lane.running != null, lastAt, lane.problem)
        }
    }

    /** The app came on screen or left it. */
    fun visible(on: Boolean) {
        var waiting = false
        synchronized(lock) {
            if (on == (screen != null)) return
            if (on) {
                touchedAt = now()
                back = false
                screen = scope.launch {
                    // Listened to on screen only: off screen the job waits for the internet.
                    launch {
                        online.collect {
                            synchronized(lock) { back = true }
                            wake.trySend(Unit)
                        }
                    }
                    accounts.active.distinctUntilChanged().collectLatest { watch(it) }
                }
            } else {
                screen?.cancel()
                screen = null
                waiting = lanes.values.any { it.timer?.isActive == true || it.running != null || it.failures > 0 }
                lanes.values.forEach { it.dropTimer() }
            }
        }
        if (on) return
        // A job outlives the app, what runs or waits here may not.
        if (waiting) later() else scope.launch { if (accounts.unsent().isNotEmpty()) later() }
    }

    /** The user touched the app. */
    fun touched() {
        synchronized(lock) {
            if (now() - touchedAt > IDLE_AFTER) {
                woke = true
                wake.trySend(Unit)
            }
            touchedAt = now()
        }
    }

    /** Ask while the profile [who] is on screen. */
    private suspend fun watch(who: SyncAccount) {
        val id = who.profileId
        publish(id)
        if (who.email == null) return
        var due = synchronized(lock) {
            val lane = lane(id)
            lane.failures > 0 || (lane.endedAt?.let { now() - it !in 0..JUST_NOW } ?: true)
        }
        while (true) {
            // Not a child: leaving the screen must not cut a round in two.
            if (due) scope.launch { sync(id) }.join()
            val left = synchronized(lock) {
                val lane = lane(id)
                if (lane.problem in NEEDS_USER) {
                    null
                } else {
                    val wait = when {
                        lane.failures > 0 -> minOf(MAX_BACKOFF, POLL shl minOf(lane.failures - 1, 10))
                        now() - touchedAt > IDLE_AFTER -> IDLE_POLL
                        else -> POLL
                    }
                    val ended = lane.endedAt ?: 0
                    // A round that ended "later than now": the clock was set back.
                    if (now() < ended) 0 else ended + wait - now()
                }
            }
            due = left != null && left <= 0
            if (!due) {
                if (left == null) wake.receive() else withTimeoutOrNull(left) { wake.receive() }
                due = synchronized(lock) {
                    val again = back || (woke && now() - (lane(id).endedAt ?: 0) > JUST_NOW)
                    woke = false
                    back = false
                    again && lane(id).problem !in NEEDS_USER
                }
            }
        }
    }
}
