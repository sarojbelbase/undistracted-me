package me.undistracted.testing

import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long

/**
 * Runs the cases of `fixtures/<file>.json` (made from the JS by mobile/tools/make-fixtures.mjs)
 * against a Kotlin port. Values JSON cannot hold are marked objects: `$undefined`, `$date`,
 * `$number` (NaN and infinity) and `$error` (the function threw).
 */
object Fixtures {
    class Case(val args: JsonArray, val now: Long, val zone: ZoneId)

    /** The id suffix the JS made in every case: the maker fixes `Math.random`. */
    const val RANDOM_SUFFIX = "4fzzzx"

    fun run(file: String, name: String, port: (Case) -> JsonElement) {
        val path = "fixtures/$file.json"
        val stream = checkNotNull(Thread.currentThread().contextClassLoader.getResourceAsStream(path)) { "no $path" }
        check(file, name, stream.use { it.readBytes().decodeToString() }, port)
    }

    /** The same as [run] on the text of a fixture file. */
    fun check(file: String, name: String, text: String, port: (Case) -> JsonElement) {
        val cases = Json.parseToJsonElement(text).jsonObject[name]?.jsonArray
        if (cases.isNullOrEmpty()) throw AssertionError("$file.json has no cases for the JS function $name")
        cases.forEachIndexed { i, element ->
            val c = element.jsonObject
            val case = Case(
                c.getValue("args").jsonArray,
                c.getValue("now").jsonPrimitive.long,
                ZoneId.of(c.getValue("zone").jsonPrimitive.content),
            )
            val expected = c.getValue("out")
            var thrown: Exception? = null
            val actual = try {
                port(case)
            } catch (e: Exception) {
                thrown = e
                JsonObject(mapOf("\$error" to JsonPrimitive(e.message ?: e.toString())))
            }
            if (!same(expected, actual)) {
                throw AssertionError(
                    "JS function $name ($file.json), case $i, zone ${case.zone}, now ${case.now}\n" +
                        "args:     ${case.args}\nJS:       $expected\nKotlin:   $actual",
                    thrown,
                )
            }
        }
    }

    fun date(ms: Long): JsonElement = JsonObject(mapOf("\$date" to JsonPrimitive(ms)))

    private fun isUndefined(e: JsonElement?) = e == null || (e is JsonObject && "\$undefined" in e)

    private fun same(expected: JsonElement?, actual: JsonElement?): Boolean {
        if (isUndefined(expected)) return isUndefined(actual)
        if (actual == null) return false
        if (expected is JsonObject && "\$number" in expected) {
            val wanted = expected.getValue("\$number").jsonPrimitive.content
            if (actual is JsonPrimitive) return !actual.isString && actual.content == wanted
        }
        return when (expected) {
            null -> false
            is JsonNull -> actual is JsonNull
            is JsonObject -> actual is JsonObject &&
                (expected.keys + actual.keys).all { same(expected[it], actual[it]) }
            is JsonArray -> actual is JsonArray && expected.size == actual.size &&
                expected.indices.all { same(expected[it], actual[it]) }
            is JsonPrimitive -> actual is JsonPrimitive && actual !is JsonNull && expected.isString == actual.isString &&
                (expected.content == actual.content || (!expected.isString && sameNumber(expected.content, actual.content)))
        }
    }

    private fun sameNumber(a: String, b: String): Boolean {
        val x = a.toDoubleOrNull() ?: return false
        return x == b.toDoubleOrNull()
    }
}
