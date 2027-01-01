package me.undistracted.data.net

/**
 * Keeps a server that does not answer from being asked again and again. After a
 * failure its host waits 30 s, then 1, 2 and 5 min. Nothing here runs on a timer:
 * the next request after the wait is the test, and it goes alone.
 */
class Breaker(private val clock: Clock) {
    /** Why a host is held. */
    enum class Hold { NoAnswer, Limited, Trouble }

    private class State {
        var misses = 0
        var until = 0L
        var limitedUntil = 0L
        /** When a wait was last set. A time before this means the clock was set back. */
        var since = 0L
        var why = Hold.NoAnswer
        var trying = false
    }

    private val hosts = HashMap<String, State>()

    private fun state(host: String) = hosts.getOrPut(host) { State() }

    /** `null` when a request may go out now. */
    @Synchronized
    fun pass(host: String): Hold? {
        val state = hosts[host] ?: return null
        val now = clock.now()
        // Or the host would wait as long as the clock went back.
        if (now < state.since) {
            state.until = 0
            state.limitedUntil = 0
            state.since = now
        }
        if (now < state.limitedUntil) return Hold.Limited
        if (state.misses == 0) return null
        if (now < state.until || state.trying) return state.why
        state.trying = true
        return null
    }

    @Synchronized
    fun answered(host: String) {
        val state = hosts[host] ?: return
        state.misses = 0
        state.trying = false
    }

    @Synchronized
    fun failed(host: String, why: Hold) {
        val state = state(host)
        val now = clock.now()
        state.trying = false
        state.since = now
        // Requests that were out together count as one miss.
        if (state.misses > 0 && now < state.until) return
        state.until = now + WAITS_MS[minOf(state.misses, WAITS_MS.lastIndex)]
        state.why = why
        state.misses++
    }

    /** The server said how long to wait. */
    @Synchronized
    fun limited(host: String, ms: Long) {
        val state = state(host)
        state.since = clock.now()
        state.limitedUntil = maxOf(state.limitedUntil, state.since + ms)
        state.misses = 0
        state.trying = false
    }

    /** We gave up: that is no news either way. */
    @Synchronized
    fun canceled(host: String) {
        hosts[host]?.trying = false
    }

    /** Forget the failures, as when the connection comes back. A server's own limit stays. */
    @Synchronized
    fun reset() {
        for (state in hosts.values) {
            state.misses = 0
            state.trying = false
        }
    }

    private companion object {
        val WAITS_MS = longArrayOf(30_000, 60_000, 120_000, 300_000)
    }
}
