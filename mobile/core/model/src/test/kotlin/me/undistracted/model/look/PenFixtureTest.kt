package me.undistracted.model.look

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Test

class PenFixtureTest {
    private fun Fixtures.Case.number(i: Int) = args[i].jsonPrimitive.double
    private fun Fixtures.Case.text(i: Int) = args[i].jsonPrimitive.content

    @Test
    fun random() = Fixtures.run("look", "random") { c ->
        val r = PenRandom(c.text(0))
        JsonArray(listOf(r.next(), r.next(), r.next(), r.range(2.0, 5.0), r.near()).map { JsonPrimitive(it) })
    }

    @Test
    fun cardBox() = Fixtures.run("look", "penBox") { c ->
        val style = PenStyle(width = 2.5)
        JsonPrimitive(penBox(c.number(0), c.number(1), c.text(2), inset = 0.3, style = style).path())
    }

    @Test
    fun plainBox() = Fixtures.run("look", "penBoxPlain") { c ->
        JsonPrimitive(penBox(c.number(0), c.number(1), c.text(2)).path())
    }

    @Test
    fun line() = Fixtures.run("look", "penLine") { c ->
        val points = listOf(PenPoint(0.5, 3.0), PenPoint(40.0, 5.0), PenPoint(90.0, 2.0), PenPoint(150.0, 4.0))
        JsonPrimitive(penLine(points, PenRandom(c.text(0))).path())
    }

    @Test
    fun tick() = Fixtures.run("look", "penTick") { c -> JsonPrimitive(penTick(c.number(0), c.text(1)).path()) }

    @Test
    fun strike() = Fixtures.run("look", "penStrike") { c ->
        JsonPrimitive(penStrike(c.number(0), c.number(1), c.text(2)).path())
    }
}
