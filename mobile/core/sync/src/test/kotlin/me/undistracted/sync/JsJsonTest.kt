package me.undistracted.sync

import io.kotest.property.Arb
import io.kotest.property.arbitrary.Codepoint
import io.kotest.property.arbitrary.az
import io.kotest.property.arbitrary.string
import io.kotest.property.checkAll
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class JsJsonTest {
    private val Fixtures.Case.text get() = args[0].jsonPrimitive.content

    private fun port(name: String, port: (Fixtures.Case) -> JsonElement) = Fixtures.run("jsjson", name, port)

    private fun orError(block: () -> String): JsonElement = try {
        JsonPrimitive(block())
    } catch (e: IllegalArgumentException) {
        buildJsonObject { put("error", true) }
    }

    private fun rewrite(c: Fixtures.Case) = JsonPrimitive(JsJson.write(JsJson.parse(c.text)))

    @Test
    fun writesLikeJs() = port("rewrite", ::rewrite)

    @Test
    fun writesRandomValuesLikeJs() = port("random", ::rewrite)

    @Test
    fun sameLikeJs() = port("same") { c ->
        JsonPrimitive(JsJson.same(JsJson.parse(c.text), JsJson.parse(c.args[1].jsonPrimitive.content)))
    }

    @Test
    fun nothingIsOnlyTheSameAsNothing() {
        assertTrue(JsJson.same(null, null))
        assertFalse(JsJson.same(null, JsonNull))
        assertFalse(JsJson.same(JsonArray(emptyList()), null))
    }

    @Test
    fun refusesWhatIsNotJson() {
        for (bad in listOf("", "abc", "{\"a\":abc}", "[01]", "+1", "1.", "NaN", "undefined", "[1,]", "{\"a\":1", "1 2")) {
            assertThrows(bad, IllegalArgumentException::class.java) { JsJson.parse(bad) }
        }
    }

    @Test
    fun encodesLikeJs() = port("encodeURIComponent") { c -> orError { encodeURIComponent(c.text) } }

    @Test
    fun decodesLikeJs() = port("decodeURIComponent") { c -> orError { decodeURIComponent(c.text) } }

    @Test
    fun decodingGivesBackWhatWasEncoded() = runTest {
        checkAll(1000, Arb.string(0, 20, Codepoint.az()), Arb.string(0, 20)) { a, b ->
            val s = (a + b).filterNot { it.isSurrogate() }
            assertEquals(s, decodeURIComponent(encodeURIComponent(s)))
        }
    }

    @Test
    fun trimsLikeJs() = port("trim") { c -> JsonPrimitive(jsTrim(c.text)) }

    @Test
    fun trimsTheSameCharacters() = port("trimmedUnits") {
        JsonArray((0..0xffff).filter { jsTrim(it.toChar().toString()).isEmpty() }.map { JsonPrimitive(it) })
    }
}
