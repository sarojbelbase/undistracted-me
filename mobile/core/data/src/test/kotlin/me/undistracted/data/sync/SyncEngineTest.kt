package me.undistracted.data.sync

import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import me.undistracted.data.Problem
import me.undistracted.sync.SyncError
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SyncEngineTest {
    private class Fake(private val scope: TestScope) : SyncAccounts {
        override val active = MutableStateFlow(SyncAccount("home", "test@example.com"))
        val rounds = mutableListOf<Long>()
        var error: String? = null
        var takes = 1.seconds
        var unsent = emptyList<String>()
        val online = MutableSharedFlow<Unit>()
        override suspend fun unsent() = unsent
        private var at: Long? = null

        override suspend fun current() = active.value
        override suspend fun account(profileId: String) = active.value.email
        override suspend fun lastAt(profileId: String) = at
        override suspend fun round(profileId: String) {
            rounds += scope.testScheduler.currentTime
            delay(takes)
            error?.let { throw SyncError(it) }
            at = scope.testScheduler.currentTime
        }
    }

    private var later = 0

    private fun TestScope.engine(fake: Fake) =
        SyncEngine(fake, backgroundScope, { testScheduler.currentTime }, fake.online) { later++ }

    private fun TestScope.pass(ms: Long) {
        advanceTimeBy(ms)
        runCurrent()
    }

    /** On screen, with the round of opening done. */
    private fun TestScope.open(fake: Fake, engine: SyncEngine) {
        engine.visible(true)
        pass(2_000)
        fake.rounds.clear()
    }

    @Test
    fun `ten edits in 3 s give one round`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        open(fake, engine)
        repeat(10) { engine.edited("home"); pass(300) }
        pass(10_000)
        assertEquals(1, fake.rounds.size)
        assertEquals(0, later)
    }

    @Test
    fun `edits without a pause give a round after 10 s`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        open(fake, engine)
        val start = testScheduler.currentTime
        repeat(30) { engine.edited("home"); pass(1_000) }
        assertEquals(start + 10_000, fake.rounds.first())
        assertEquals(2, fake.rounds.count { it < start + 25_000 })
    }

    @Test
    fun `the app and the job at once give one round`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        launch { engine.syncNow("open") }
        launch { engine.sync("home") }
        pass(5_000)
        assertEquals(1, fake.rounds.size)
    }

    @Test
    fun `an edit during a round gives one more, however many ask`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        launch { engine.syncNow("open") }
        runCurrent()
        engine.edited("home")
        runCurrent()
        launch { engine.sync("home") }
        launch { engine.sync("home") }
        pass(30_000)
        assertEquals(2, fake.rounds.size)
    }

    @Test
    fun `an edit off screen asks for the job and runs nothing here`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        engine.edited("home")
        pass(60_000)
        assertEquals(1, later)
        assertTrue(fake.rounds.isEmpty())
    }

    @Test
    fun `leaving with an unsent edit hands it to the job`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        open(fake, engine)
        engine.edited("home")
        runCurrent()
        engine.visible(false)
        pass(20.minutes.inWholeMilliseconds)
        assertEquals(1, later)
        assertTrue(fake.rounds.isEmpty())
    }

    @Test
    fun `leaving during a round asks for the job`() = runTest {
        val fake = Fake(this)
        fake.takes = 30.seconds
        val engine = engine(fake)
        engine.visible(true)
        runCurrent()
        engine.visible(false)
        runCurrent()
        assertEquals(1, later)
    }

    @Test
    fun `leaving after a failed round asks for the job`() = runTest {
        val fake = Fake(this)
        fake.error = "offline"
        val engine = engine(fake)
        open(fake, engine)
        engine.visible(false)
        runCurrent()
        assertEquals(1, later)
    }

    @Test
    fun `leaving asks for the job only when something waits to be sent`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        open(fake, engine)
        engine.visible(false)
        runCurrent()
        assertEquals(0, later)
        open(fake, engine)
        fake.unsent = listOf("work")
        engine.visible(false)
        runCurrent()
        assertEquals(1, later)
    }

    @Test
    fun `the internet coming back starts a round, on screen only`() = runTest {
        val fake = Fake(this)
        fake.takes = 0.seconds
        fake.error = "offline"
        val engine = engine(fake)
        open(fake, engine)
        fake.error = null
        launch { fake.online.emit(Unit) }
        pass(0)
        assertEquals(1, fake.rounds.size)
        assertEquals(null, engine.state.value.problem)
        engine.visible(false)
        runCurrent()
        assertEquals(0, fake.online.subscriptionCount.value)
    }

    @Test
    fun `no account makes no round and no job`() = runTest {
        val fake = Fake(this)
        fake.active.value = SyncAccount("home", null)
        val engine = engine(fake)
        engine.visible(true)
        engine.edited("home")
        pass(10.minutes.inWholeMilliseconds)
        engine.syncNow("button")
        engine.visible(false)
        engine.edited("home")
        runCurrent()
        assertTrue(fake.rounds.isEmpty())
        assertEquals(0, later)
        assertFalse(engine.state.value.on)
    }

    @Test
    fun `on screen it asks every 60 s and every 5 min after 5 min without a touch`() = runTest {
        val fake = Fake(this)
        fake.takes = 0.seconds
        val engine = engine(fake)
        engine.visible(true)
        pass(5.minutes.inWholeMilliseconds)
        assertEquals(listOf(0L, 60_000, 120_000, 180_000, 240_000, 300_000), fake.rounds)
        fake.rounds.clear()
        pass(15.minutes.inWholeMilliseconds)
        assertEquals(listOf(600_000L, 900_000, 1_200_000), fake.rounds)
        fake.rounds.clear()
        pass(30_000)
        engine.touched()
        pass(0)
        assertEquals(listOf(1_230_000L), fake.rounds)
        pass(60_000)
        assertEquals(listOf(1_230_000L, 1_290_000), fake.rounds)
        engine.visible(false)
        pass(30.minutes.inWholeMilliseconds)
        assertEquals(2, fake.rounds.size)
    }

    @Test
    fun `failures wait longer each time`() = runTest {
        val fake = Fake(this)
        fake.takes = 0.seconds
        fake.error = "offline"
        val engine = engine(fake)
        engine.visible(true)
        pass(8.minutes.inWholeMilliseconds)
        assertEquals(listOf(0L, 60_000, 180_000, 420_000), fake.rounds)
        assertEquals(Problem.Offline, engine.state.value.problem)
    }

    @Test
    fun `what needs the user is not asked again by itself`() = runTest {
        val fake = Fake(this)
        fake.error = "signed_out"
        val engine = engine(fake)
        engine.visible(true)
        pass(2.minutes.inWholeMilliseconds)
        assertEquals(1, fake.rounds.size)
        assertEquals(Problem.SignedOut, engine.state.value.problem)
        // Sync now works, and the asking starts again.
        fake.error = null
        launch { engine.syncNow("button") }
        pass(2_000)
        assertEquals(null, engine.state.value.problem)
        pass(61_000)
        assertEquals(3, fake.rounds.size)
    }

    @Test
    fun `a clock set back does not stop the asking`() = runTest {
        val fake = Fake(this)
        fake.takes = 0.seconds
        var back = 0L
        val engine = SyncEngine(fake, backgroundScope, { testScheduler.currentTime + 1_000_000_000 - back }, fake.online) { later++ }
        engine.visible(true)
        pass(1_000)
        // A day back while on screen: the next ask comes as usual.
        back = 86_400_000
        pass(2.minutes.inWholeMilliseconds)
        assertTrue(fake.rounds.size >= 3)
        // And once more while away: opening asks at once.
        engine.visible(false)
        back *= 2
        fake.rounds.clear()
        engine.visible(true)
        pass(1_000)
        assertEquals(1, fake.rounds.size)
    }

    @Test
    fun `the state follows a round`() = runTest {
        val fake = Fake(this)
        val engine = engine(fake)
        engine.visible(true)
        runCurrent()
        assertEquals(SyncState(on = true, syncing = true), engine.state.value)
        assertTrue(engine.state.value.joining)
        pass(1_000)
        assertEquals(SyncState(on = true, lastAt = 1_000), engine.state.value)
        for ((code, problem) in listOf(
            "full" to Problem.Full, "newer" to Problem.Newer, "no_access" to Problem.NoScope,
            "legacy_only" to Problem.LegacyOnly, "anything" to Problem.Failed,
        )) {
            fake.error = code
            launch { engine.syncNow("button") }
            pass(1_000)
            assertEquals(problem, engine.state.value.problem)
        }
    }
}
