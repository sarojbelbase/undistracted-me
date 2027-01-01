package me.undistracted.model.calendar

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import me.undistracted.model.events.Event
import me.undistracted.model.shared.Holiday
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Test

class CalendarFixtureTest {
    @Test
    fun eventDates() = Fixtures.run("calendar", "buildEventDateSet") { c ->
        JsonArray(buildEventDateSet(c.args[0].jsonArray.map { Event.of(it.jsonObject) }).map(::JsonPrimitive))
    }

    @Test
    fun `holidays are kept by date, the two kinds apart`() {
        val found = holidayLookup(
            listOf(
                Holiday("2027-01-01", "A", "nepali"),
                Holiday("2027-01-01", "B", "international"),
                Holiday("2027-01-01", "C", "nepali"),
                Holiday("", "D", "nepali"),
            ),
        )
        assertEquals(mapOf("2027-01-01" to listOf("A", "C")), found.names)
        assertEquals(mapOf("2027-01-01" to listOf("B")), found.intlNames)
    }
}
