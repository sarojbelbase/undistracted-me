package me.undistracted.sync

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StampsTest {
    private val device = "0123456789ab"
    private val now = 1_800_000_000_000L
    private val day = 86_400_000L

    @Test
    fun stampIsTimeThenCountThenDevice() {
        assertEquals("0mywpiww0-0001-0123456789ab", Stamps.make(now, 1, device))
        assertEquals(now, Stamps.time("0mywpiww0-0001-0123456789ab"))
        assertEquals("000000000-0000-$device", Stamps.oldest(device))
    }

    @Test
    fun aClockTwoDaysBehindStillGivesANewerStamp() {
        val old = Stamps.make(now, 5, "ffffffffffff")
        val next = Stamper(now - 2 * day, device).next(old)
        assertTrue("$next is not after $old", next > old)
        assertEquals(now, Stamps.time(next))
    }

    /** The user sets the clock back between edits, each edit its own batch. */
    @Test
    fun stampsStillRiseWhenTheClockJumpsBack() {
        var last: String? = null
        for (clock in listOf(now, now - day, now - 2 * day, now + 1, now - day, now, 0L)) {
            val next = Stamper(clock, device).next(last)
            assertTrue("$next is not after $last", last == null || next > last)
            last = next
        }
    }
}
