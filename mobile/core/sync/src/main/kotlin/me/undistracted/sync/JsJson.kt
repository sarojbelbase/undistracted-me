package me.undistracted.sync

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * JSON the way the extension's `JSON.parse`, `JSON.stringify` and `sameValue` treat it.
 * Sync breaks ties by comparing this text, so both sides must write the same bytes.
 */
object JsJson {
    private val literal = Regex("""true|false|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?""")

    /** Throws [IllegalArgumentException] on text that is not JSON. Numbers keep their text. */
    fun parse(text: String): JsonElement = Json.parseToJsonElement(text).also(::checkWords)

    /** The library also reads bare words, which `JSON.parse` does not. */
    private fun checkWords(e: JsonElement) {
        when (e) {
            is JsonObject -> e.values.forEach(::checkWords)
            is JsonArray -> e.forEach(::checkWords)
            is JsonNull -> Unit
            is JsonPrimitive -> require(e.isString || literal.matches(e.content)) { "not JSON: a bare word" }
        }
    }

    /** `JSON.stringify(value)`. */
    fun write(e: JsonElement): String = buildString { value(e) }

    /** `sameValue`: equal in depth, key order does not count. `null` stands for `undefined`. */
    fun same(a: JsonElement?, b: JsonElement?): Boolean = when {
        a == null || b == null -> a === b
        a is JsonObject -> b is JsonObject && a.size == b.size && a.all { (k, v) -> k in b && same(v, b[k]) }
        a is JsonArray -> b is JsonArray && a.size == b.size && a.indices.all { same(a[it], b[it]) }
        a is JsonNull || b is JsonNull -> a is JsonNull && b is JsonNull
        a is JsonPrimitive && b is JsonPrimitive && a.isString == b.isString ->
            a.content == b.content || (!a.isString && sameNumber(a.content, b.content))
        else -> false
    }

    private fun sameNumber(a: String, b: String): Boolean {
        val x = a.toDoubleOrNull() ?: return false
        val y = b.toDoubleOrNull() ?: return false
        return x == y
    }

    private fun StringBuilder.value(e: JsonElement) {
        when (e) {
            is JsonObject -> {
                append('{')
                jsOrder(e.keys).forEachIndexed { i, key ->
                    if (i > 0) append(',')
                    quoted(key)
                    append(':')
                    value(e.getValue(key))
                }
                append('}')
            }
            is JsonArray -> {
                append('[')
                e.forEachIndexed { i, item ->
                    if (i > 0) append(',')
                    value(item)
                }
                append(']')
            }
            is JsonPrimitive -> if (e.isString) quoted(e.content) else append(e.content)
        }
    }

    /** A JS object gives its array index keys first, in rising order, then the rest as they came. */
    private fun jsOrder(keys: Set<String>): List<String> {
        val (indexes, others) = keys.partition(::isIndex)
        return indexes.sortedBy { it.toLong() } + others
    }

    private const val MAX_INDEX = 4294967294L

    private fun isIndex(key: String): Boolean =
        key.length in 1..10 && key.all { it in '0'..'9' } && (key == "0" || key[0] != '0') && key.toLong() <= MAX_INDEX

    private fun StringBuilder.quoted(s: String) {
        append('"')
        var i = 0
        while (i < s.length) {
            val c = s[i]
            when {
                c == '"' -> append("\\\"")
                c == '\\' -> append("\\\\")
                c == '\b' -> append("\\b")
                c == '\t' -> append("\\t")
                c == '\n' -> append("\\n")
                c == '\u000c' -> append("\\f")
                c == '\r' -> append("\\r")
                c.isHighSurrogate() && i + 1 < s.length && s[i + 1].isLowSurrogate() -> {
                    append(c).append(s[i + 1])
                    i++
                }
                c < ' ' || c.isSurrogate() -> append("\\u").append(c.code.toString(16).padStart(4, '0'))
                else -> append(c)
            }
            i++
        }
        append('"')
    }
}
