package me.undistracted.model.occasions

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Test

class OccasionsFixtureTest {
    /** A number as the JS reads it: a string is parsed, a marked NaN or undefined is NaN. */
    private fun number(e: JsonElement): Double = when {
        e is JsonObject -> e["\$number"]?.jsonPrimitive?.content?.toDouble() ?: Double.NaN
        e is JsonPrimitive && e !is JsonNull -> e.content.toDoubleOrNull() ?: Double.NaN
        else -> Double.NaN
    }

    private fun text(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    @Test
    fun nextOccurrence() = Fixtures.run("occasions", "nextOccurrence") { c ->
        Fixtures.date(nextOccurrence(number(c.args[0]), number(c.args[1]), c.now, c.zone))
    }

    @Test
    fun daysAway() = Fixtures.run("occasions", "daysAway") { c ->
        JsonPrimitive(daysAway(c.args[0].jsonPrimitive.long, c.now, c.zone))
    }

    @Test
    fun computeUpcoming() = Fixtures.run("occasions", "computeUpcoming") { c ->
        val raw = c.args[0].jsonArray.map { Occasion.read(it.jsonObject)!! }
        val limit = c.args.getOrNull(1)?.jsonPrimitive?.content?.toInt() ?: 3
        JsonArray(
            computeUpcoming(raw, c.now, c.zone, limit).map { u ->
                JsonObject(u.occasion.json + ("nextDate" to Fixtures.date(u.nextDate)) + ("daysAway" to JsonPrimitive(u.daysAway)))
            },
        )
    }

    @Test
    fun occasionTitle() = Fixtures.run("occasions", "occasionTitle") { c ->
        val o = c.args[0].jsonObject
        JsonPrimitive(occasionTitle(text(o["name"]).orEmpty(), text(o["type"]).orEmpty(), text(o["_source"])))
    }

    @Test
    fun typeLabel() = Fixtures.run("occasions", "typeLabel") { c -> JsonPrimitive(typeLabel(text(c.args[0]).orEmpty())) }

    @Test
    fun avatarColor() = Fixtures.run("occasions", "avatarColor") { c ->
        // A name that is undefined is "" in the JS, so it gets the first color.
        val name = c.args[0].let { if (it is JsonObject && "\$undefined" in it) null else text(it) }
        JsonObject(mapOf("fg" to JsonPrimitive(avatarColor(name))))
    }

    @Test
    fun avatarLetter() = Fixtures.run("occasions", "avatarLetter") { c -> JsonPrimitive(avatarLetter(text(c.args[0]))) }
}
