package me.undistracted.model

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class SmokeTest {
    @Test
    fun readsDates() {
        assertEquals(2027, LocalDate.parse("2027-01-01").year)
    }
}
