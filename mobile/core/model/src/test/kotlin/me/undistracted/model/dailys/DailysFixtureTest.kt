package me.undistracted.model.dailys

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Test

class DailysFixtureTest {
    private fun text(entry: JsonElement) = entry.jsonObject.getValue("text").jsonPrimitive.content

    @Test
    fun dayIndex() = Fixtures.run("dailys", "dayIndex") { c -> JsonPrimitive(dayIndex(c.args[0].jsonPrimitive.long)) }

    @Test
    fun pickForDay() = Fixtures.run("dailys", "pickForDay") { c ->
        pickForDay(c.args[0].jsonArray, c.args[1].jsonPrimitive.long)
    }

    @Test
    fun pickShort() = Fixtures.run("dailys", "pickShort") { c ->
        pickShort(c.args[0].jsonArray, c.args[1].jsonPrimitive.long, ::text)
    }
}
