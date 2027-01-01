package me.undistracted.model.look

import java.time.ZoneId
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Test

class SunTimeFixtureTest {
    @Test
    fun sunTimes() = Fixtures.run("look", "getSunTimes") { c ->
        val (lat, lon, ms) = c.args.map { it.jsonPrimitive }
        getSunTimes(lat.double, lon.double, ms.long, c.zone)
            ?.let { JsonObject(mapOf("sunrise" to Fixtures.date(it.sunrise), "sunset" to Fixtures.date(it.sunset))) }
            ?: JsonNull
    }

    @Test
    fun autoMode() = Fixtures.run("look", "computeAutoMode") { c ->
        val (ms, lat, lon) = c.args.map { it.jsonPrimitive }
        JsonPrimitive(computeAutoMode(ms.long, c.zone, Place(lat.double, lon.double)))
    }

    @Test
    fun withoutAPlaceItIsKathmandu() {
        val zone = ZoneId.of("Asia/Kathmandu")
        // 12:00 and 23:00 in Kathmandu on 2027-01-01. The phone's own theme has no say.
        assertEquals("light", computeAutoMode(1798784100000, zone, systemDark = true))
        assertEquals("dark", computeAutoMode(1798823700000, zone, systemDark = false))
    }
}
