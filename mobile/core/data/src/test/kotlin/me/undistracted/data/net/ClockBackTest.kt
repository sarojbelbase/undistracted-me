package me.undistracted.data.net

import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

private const val A_DAY = 24L * 60 * 60 * 1000

/** Somebody sets the clock of the phone back. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ClockBackTest {
    @get:Rule val folder = TemporaryFolder()
    private val server = MockWebServer()

    @Before fun start() = server.start()

    @After fun stop() = server.close()

    @Test
    fun aSavedAnswerFromTheFutureIsNotFresh() = runTest {
        val net = Net(folder.newFolder())
        server.enqueue(answer(body = "one"))
        server.enqueue(answer(body = "two"))
        net.client.get(server.url("/x"), 30.minutes)
        net.clock.pass(-A_DAY)
        assertEquals("two", net.client.get(server.url("/x"), 30.minutes).value)
    }

    @Test
    fun aHostIsNotHeldForAsLongAsTheClockWentBack() {
        val clock = FakeClock()
        val breaker = Breaker(clock)
        breaker.failed("a", Breaker.Hold.NoAnswer)
        breaker.limited("b", 7_000)
        clock.pass(-A_DAY)
        assertNull(breaker.pass("a"))
        assertNull(breaker.pass("b"))
    }
}
