package me.undistracted.sync

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class FixturesTest {
    private fun case(args: String, out: String) = """{"args":$args,"now":0,"zone":"UTC","out":$out}"""
    private fun file(vararg cases: String) = """{"double":[${cases.joinToString(",")}]}"""

    private val doubles = file(case("[1]", "2"), case("[4]", "8"))
    private fun twice(c: Fixtures.Case): JsonElement = JsonPrimitive(c.args[0].jsonPrimitive.int * 2)

    private fun passes(out: String, actual: JsonElement) =
        Fixtures.check("t", "double", file(case("[]", out))) { actual }

    @Test
    fun aRightPortPasses() {
        var ran = 0
        Fixtures.check("t", "double", doubles) { ran++; twice(it) }
        assertEquals(2, ran)
    }

    @Test
    fun aWrongPortFailsWithTheCaseNumber() {
        val e = assertThrows(AssertionError::class.java) {
            Fixtures.check("t", "double", doubles) { JsonPrimitive(2) }
        }
        val message = e.message.orEmpty()
        assertTrue(message, "JS function double" in message && "case 1" in message)
        assertTrue(message, "JS:       8" in message && "Kotlin:   2" in message)
    }

    @Test
    fun markedValues() {
        passes("""{"a":{"${'$'}undefined":true}}""", JsonObject(emptyMap()))
        passes("""{"${'$'}date":5}""", Fixtures.date(5))
        passes("""{"${'$'}number":"Infinity"}""", JsonPrimitive(Double.POSITIVE_INFINITY))
        passes("60", JsonPrimitive(60.0))
        Fixtures.check("t", "double", file(case("[]", """{"${'$'}error":"bad"}"""))) { throw IllegalStateException("bad") }
    }

    @Test
    fun differentKindsFail() {
        assertThrows(AssertionError::class.java) { passes("\"8\"", JsonPrimitive(8)) }
        assertThrows(AssertionError::class.java) { passes("""{"a":1}""", JsonObject(emptyMap())) }
    }

    @Test
    fun aFunctionWithoutCasesFails() {
        assertThrows(AssertionError::class.java) { Fixtures.check("t", "other", doubles, ::twice) }
    }
}
