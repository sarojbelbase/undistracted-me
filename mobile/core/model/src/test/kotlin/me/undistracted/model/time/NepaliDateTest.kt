package me.undistracted.model.time

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NepaliDateTest {
    @Test
    fun anchors() {
        assertEquals("2083 9 17", adToBs(2027, 1, 1))
        assertEquals("2027-01-01", bsToAd(2083, 9, 17))
        assertEquals("2000 9 17", adToBs(1944, 1, 1))
        assertEquals("1944-01-01", bsToAd(2000, 9, 17))
    }

    @Test
    fun everyDayBothWays() {
        // Every day from the start of the table to its last day converts to a BS date and back to the same day.
        var day = LocalDate.of(1944, 1, 1)
        val last = LocalDate.of(2133, 4, 13)
        var checked = 0
        while (!day.isAfter(last)) {
            val bs = adToBs(day.year, day.monthValue, day.dayOfMonth)
            assertEquals("no BS date for $day", true, bs != null)
            val parts = bs!!.split(' ').map { it.toInt() }
            assertEquals("$day", day.toString(), bsToAd(parts[0], parts[1], parts[2]))
            day = day.plusDays(1)
            checked++
        }
        assertEquals(java.time.temporal.ChronoUnit.DAYS.between(LocalDate.of(1944, 1, 1), last) + 1, checked.toLong())
    }

    @Test
    fun outsideTheTable() {
        assertNull(adToBs(1943, 12, 31))
        assertNull(adToBs(2134, 1, 1))
        assertNull(bsToAd(1999, 1, 1))
        assertNull(bsToAd(2083, 13, 1))
        assertNull(bsToAd(2076, 2, 33))
    }
}
