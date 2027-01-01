package me.undistracted.model.clock

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import me.undistracted.model.time.getDateParts
import me.undistracted.testing.Fixtures
import org.junit.Test

/** The cases of mobile/tools/fixtures/clock.mjs, run against the ports. */
class ClockFixtureTest {
    private fun Fixtures.Case.text(i: Int): String = args[i].jsonPrimitive.content

    @Test
    fun getTimeParts() = Fixtures.run("clock", "getTimeParts") { c ->
        val p = getTimeParts(c.text(0), c.now, c.zone)
        buildJsonObject {
            put("time", p.time)
            put("period", p.period)
            put(
                "greeting",
                buildJsonObject {
                    put("from", p.greeting.from)
                    put("prefix", p.greeting.prefix)
                    put("label", p.greeting.label)
                },
            )
            put("weekday", p.weekday)
        }
    }

    @Test
    fun getTimeInZone() = Fixtures.run("clock", "getTimeInZone") { c ->
        val z = getTimeInZone(c.text(0), c.text(1), c.now, c.zone)
        buildJsonObject {
            put("time", z.time)
            put("period", z.period)
        }
    }

    @Test
    fun getDateParts() = Fixtures.run("clock", "getDateParts") { c ->
        val d = getDateParts(c.text(0), c.now, c.zone)
        if (d == null) {
            JsonNull
        } else {
            buildJsonObject {
                put("weekday", d.weekday)
                put("month", d.month)
                put("day", d.day)
                put("year", d.year)
            }
        }
    }

    @Test
    fun getProgress() = Fixtures.run("clock", "getProgress") { c ->
        val p = getProgress(c.text(0), c.text(1), c.now, c.zone)
        buildJsonObject {
            put("percentage", p.percentage)
            put("filledDots", p.filledDots)
            put("label", p.label)
            put("subtitle", p.subtitle)
        }
    }
}
