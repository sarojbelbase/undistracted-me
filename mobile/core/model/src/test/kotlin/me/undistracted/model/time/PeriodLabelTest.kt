package me.undistracted.model.time

import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class PeriodLabelTest {
    private val kathmandu = ZoneId.of("Asia/Kathmandu")

    @Test
    fun labelsOfTheWeekMonthAndYear() {
        val now = 1798800000000L // 2027-01-01 in Kathmandu
        assertEquals("This Week", getPeriodLabel("week", 0, now, kathmandu))
        assertEquals("Last Week", getPeriodLabel("week", -1, now, kathmandu))
        assertEquals("Jan 4 – Jan 10", getPeriodLabel("week", 1, now, kathmandu))
        assertEquals("This Month", getPeriodLabel("month", 0, now, kathmandu))
        assertEquals("Dec 2026", getPeriodLabel("month", -1, now, kathmandu))
        assertEquals("This Year", getPeriodLabel("year", 0, now, kathmandu))
        assertEquals("2026", getPeriodLabel("year", -1, now, kathmandu))
    }
}
