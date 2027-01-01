package me.undistracted.data.net

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BreakerTest {
    private val clock = FakeClock()
    private val breaker = Breaker(clock)

    private fun heldFor(ms: Long) {
        clock.pass(ms - 1)
        assertEquals(Breaker.Hold.NoAnswer, breaker.pass("a"))
        clock.pass(1)
        assertNull(breaker.pass("a"))
    }

    @Test
    fun waits30sThen1Then2Then5Minutes() {
        for (wait in listOf(30_000L, 60_000L, 120_000L, 300_000L, 300_000L)) {
            breaker.failed("a", Breaker.Hold.NoAnswer)
            heldFor(wait)
        }
    }

    @Test
    fun oneAnswerStartsTheStepsAgain() {
        breaker.failed("a", Breaker.Hold.NoAnswer)
        heldFor(30_000)
        breaker.failed("a", Breaker.Hold.NoAnswer)
        clock.pass(60_000)
        assertNull(breaker.pass("a"))
        breaker.answered("a")
        breaker.failed("a", Breaker.Hold.NoAnswer)
        heldFor(30_000)
    }

    @Test
    fun onlyOneRequestTestsTheLine() {
        breaker.failed("a", Breaker.Hold.NoAnswer)
        clock.pass(30_000)
        assertNull(breaker.pass("a"))
        assertEquals(Breaker.Hold.NoAnswer, breaker.pass("a"))
        breaker.canceled("a")
        assertNull(breaker.pass("a"))
    }

    @Test
    fun failuresAtTheSameTimeCountOnce() {
        repeat(3) { breaker.failed("a", Breaker.Hold.NoAnswer) }
        heldFor(30_000)
    }

    @Test
    fun oneHostDoesNotHoldAnother() {
        breaker.failed("a", Breaker.Hold.Trouble)
        assertNull(breaker.pass("b"))
    }

    @Test
    fun resetForgetsFailuresButNotALimit() {
        breaker.failed("a", Breaker.Hold.NoAnswer)
        breaker.limited("b", 7_000)
        breaker.reset()
        assertNull(breaker.pass("a"))
        assertEquals(Breaker.Hold.Limited, breaker.pass("b"))
    }
}
