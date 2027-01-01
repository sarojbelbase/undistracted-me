package me.undistracted.model.clock

import java.time.LocalDateTime
import java.time.ZoneId
import kotlin.math.abs
import me.undistracted.model.shared.Shared
import me.undistracted.model.time.NEPAL_OFFSET
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Rules of the clock, date and progress that the fixtures do not cover: change moments, settings and zones. */
class ClockRulesTest {
    private val kathmandu = ZoneId.of("Asia/Kathmandu")
    private val newYork = ZoneId.of("America/New_York")

    private fun at(date: String, time: String, zone: ZoneId): Long =
        LocalDateTime.parse("${date}T$time").atZone(zone).toInstant().toEpochMilli()

    @Test
    fun twelveAndTwentyFourHours() {
        val noon = at("2027-01-01", "12:05", kathmandu)
        assertEquals("12:05", getTimeParts("12h", noon, kathmandu).time)
        assertEquals("PM", getTimeParts("12h", noon, kathmandu).period)
        val midnight = at("2027-01-01", "00:00", kathmandu)
        assertEquals("12:00", getTimeParts("12h", midnight, kathmandu).time)
        assertEquals("AM", getTimeParts("12h", midnight, kathmandu).period)
        assertEquals("12:05", getTimeParts("24h", noon, kathmandu).time)
        assertEquals("00:00", getTimeParts("24h", midnight, kathmandu).time)
        assertNull(getTimeParts("24h", noon, kathmandu).period)
    }

    @Test
    fun weekdayAndGreetingOfTheZone() {
        val parts = getTimeParts("24h", at("2027-01-01", "09:00", kathmandu), kathmandu)
        assertEquals("Friday", parts.weekday)
        assertEquals(9, parts.greeting.from) // the pool that starts at 09:00
    }

    @Test
    fun clockFormatFollowsThePhoneOnlyForSystem() {
        assertEquals("12h", clockFormat("system", phone12h = true))
        assertEquals("24h", clockFormat("system", phone12h = false))
        assertEquals("24h", clockFormat("24h", phone12h = true))
        assertEquals("12h", clockFormat("12h", phone12h = false))
    }

    @Test
    fun zoneTimeOfAnotherZone() {
        val now = at("2027-01-01", "12:00", kathmandu) // 01:15 the day before in New York
        assertEquals(ZoneTime("01:15", "AM"), getTimeInZone("America/New_York", "12h", now, kathmandu))
        assertEquals("01:15", getTimeInZone("America/New_York", "24h", now, kathmandu).time)
    }

    @Test
    fun zoneNameComesFromTheZoneTableOrTheId() {
        val listed = Shared.timeZones.items.first { it.tz == "Asia/Kathmandu" }.name
        assertEquals(listed, zoneName("Asia/Kathmandu"))
        assertEquals("Not/AZone", zoneName("Not/AZone"))
    }

    @Test
    fun greetingChangesAtItsHourAndAtMidnight() {
        assertEquals(at("2027-01-01", "05:00", kathmandu), clockNextChange(at("2027-01-01", "04:30", kathmandu), kathmandu))
        assertEquals(at("2027-01-01", "14:00", kathmandu), clockNextChange(at("2027-01-01", "12:30", kathmandu), kathmandu))
        assertEquals(at("2027-01-02", "00:00", kathmandu), clockNextChange(at("2027-01-01", "22:30", kathmandu), kathmandu))
    }

    @Test
    fun dateChangesAtMidnightOfNepalForNeAndOfThePhoneForEn() {
        val now = at("2027-01-01", "12:00", newYork)
        val nepalMidnight = LocalDateTime.parse("2027-01-02T00:00").atZone(NEPAL_OFFSET).toInstant().toEpochMilli()
        assertEquals(nepalMidnight, dateNextChange("ne", now, newYork))
        assertEquals(at("2027-01-02", "00:00", newYork), dateNextChange("en", now, newYork))
    }

    @Test
    fun systemDateLanguageFollowsTheCalendar() {
        assertEquals("ne", dateLanguage("system", calendarIsBs = true))
        assertEquals("en", dateLanguage("system", calendarIsBs = false))
        assertEquals("en", dateLanguage("en", calendarIsBs = true))
    }

    @Test
    fun weekStartsOnMonday() {
        val p = getProgress("week", "ad", at("2026-12-28", "00:00", kathmandu), kathmandu)
        assertEquals(0, p.percentage)
        assertEquals("Dec 28 to Jan 3", p.subtitle)
        assertEquals("Week", p.label)
    }

    @Test
    fun yearInBothCalendars() {
        val now = at("2027-01-01", "12:00", kathmandu)
        assertEquals("January 2027", getProgress("year", "ad", now, kathmandu).subtitle)
        assertEquals("Poush 2083", getProgress("year", "bs", now, kathmandu).subtitle)
    }

    @Test
    fun progressWaitsForTheNextWholePercentAndAtLeastFifteenMinutes() {
        val noon = at("2027-01-01", "12:00", kathmandu)
        // 50 percent now: the next whole percent is 14.4 minutes away, so the floor of 15 minutes applies.
        assertEquals(noon + 15 * 60_000L, progressNextChange("day", "ad", noon, kathmandu))
        // The year is at 0 percent: 1 percent of 365 days is 3.65 days.
        val yearStart = at("2027-01-01", "00:00", kathmandu)
        val wait = progressNextChange("year", "ad", yearStart, kathmandu) - yearStart
        assertTrue(abs(wait - 315_360_000L) <= 60_000L)
    }
}
