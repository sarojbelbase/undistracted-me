package me.undistracted.model.look

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import me.undistracted.testing.Fixtures
import org.junit.Test

class LookFixtureTest {
    private fun JsonElement.text() = (this as JsonPrimitive).contentOrNull

    @Test
    fun cleanLookOfStoredSettings() = Fixtures.run("look", "cleanLook") { c ->
        cleanLook(c.args[0] as? JsonObject) ?: JsonNull
    }

    @Test
    fun styleNames() = Fixtures.run("look", "styleOf") { c -> JsonPrimitive(styleOf(c.args[0].text())) }

    @Test
    fun inkOnAFill() = Fixtures.run("look", "retroInk") { c -> JsonPrimitive(retroInk(c.args[0].text()!!)) }

    @Test
    fun inksOfABlock() = Fixtures.run("look", "inksOn") { c ->
        val t = inksOn(c.args[0].text()!!)
        JsonObject(
            mapOf(
                "ink" to t.ink, "muted" to t.muted, "soft" to t.soft, "raised" to t.raised,
                "strong" to t.strong, "line" to t.line, "edge" to t.edge,
            ).mapValues { JsonPrimitive(it.value) },
        )
    }

    @Test
    fun widgetColors() = Fixtures.run("look", "retroFill") { c ->
        JsonPrimitive(retroFill(c.args[0].text()!!, c.args.getOrNull(1)?.text(), c.args.getOrNull(2)?.text()))
    }
}
