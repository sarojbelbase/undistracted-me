package me.undistracted.model.notes

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.random.Random

/** The functions of the Notes JS, on the cases made by mobile/tools/fixtures/notes.mjs. */
class NotesFixtureTest {
    private fun run(name: String, port: (Fixtures.Case) -> JsonElement) = Fixtures.run("notes", name, port)

    private fun optStr(c: Fixtures.Case, i: Int): String? = (c.args.getOrNull(i) as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun str(c: Fixtures.Case, i: Int = 0) = optStr(c, i)!!

    private fun json(vararg pairs: Pair<String, Any>) = JsonObject(
        pairs.associate { (k, v) ->
            k to when (v) {
                is JsonElement -> v
                is String -> JsonPrimitive(v)
                is Boolean -> JsonPrimitive(v)
                is Number -> JsonPrimitive(v)
                else -> error("$v")
            }
        },
    )

    private fun strings(list: List<String>) = JsonArray(list.map(::JsonPrimitive))

    private fun address(a: Address) = json("from" to a.from, "to" to a.to, "text" to a.text, "url" to a.url)

    private fun pieces(list: List<Inline>): JsonArray = JsonArray(
        list.map { piece ->
            when (piece) {
                is Inline.Words -> JsonPrimitive(piece.text)
                Inline.Break -> json("br" to true)
                is Inline.Web -> json("web" to piece.text)
                is Inline.Code -> json("code" to piece.text)
                is Inline.Link -> json("link" to pieces(piece.children))
                is Inline.Styled -> json("style" to piece.style.name, "children" to pieces(piece.children))
            }
        },
    )

    private fun kind(k: ListKind) = when (k) {
        ListKind.Bullet -> "ul"
        ListKind.Number -> "ol"
        ListKind.Check -> "check"
    }

    private fun block(b: Block): JsonElement = when (b) {
        is Block.Code -> json("type" to "code", "text" to b.text)
        Block.Rule -> json("type" to "rule")
        is Block.Heading -> json("type" to "h${b.level}", "text" to b.text)
        is Block.Quote -> json("type" to "quote", "lines" to strings(b.lines))
        is Block.Paragraph -> json("type" to "p", "text" to b.text)
        is Block.Items -> json(
            "type" to "list",
            "kind" to kind(b.kind),
            "items" to JsonArray(
                b.items.map {
                    json("kind" to kind(it.kind), "depth" to it.depth, "start" to it.start, "checked" to it.checked, "text" to it.text)
                },
            ),
        )
    }

    @Test
    fun noteText() {
        run("splitNote") { c ->
            val s = splitNote(optStr(c, 0))
            json("titleLine" to s.titleLine, "bodyText" to s.bodyText)
        }
        run("mergeNote") { c -> JsonPrimitive(mergeNote(str(c), optStr(c, 1))) }
        run("countWords") { c -> JsonPrimitive(countWords(optStr(c, 0))) }
        run("noteLabel") { c -> JsonPrimitive(noteLabel(optStr(c, 0))) }
        run("migrateNotes") { c ->
            var n = 0
            JsonArray(migrateNotes(c.args[0], c.now) { "uuid-${n++}" }.map { it.toJson() })
        }
    }

    @Test
    fun addresses() {
        run("cleanAddress") { c -> cleanAddress(optStr(c, 0))?.let(::JsonPrimitive) ?: JsonNull }
        run("isAddress") { c -> JsonPrimitive(isAddress(str(c))) }
        run("addressesIn") { c -> JsonArray(addressesIn(str(c)).map(::address)) }
    }

    @Test
    fun readableSigns() {
        run("readable") { c -> JsonPrimitive(readable(str(c))) }
        run("plainText") { c -> JsonPrimitive(plainText(str(c))) }
    }

    @Test
    fun writtenSigns() {
        run("tidy") { c -> JsonPrimitive(tidy(str(c))) }
        run("escapeWords") { c ->
            JsonPrimitive(escapeWords(str(c), c.args[1].jsonPrimitive.boolean, c.args[2].jsonPrimitive.boolean))
        }
        val other = Regex("""^\s*(#{1,6}\s|>\s|[-*+]\s|\d+\.\s|\[[ xX]?\]\s)""")
        run("asText") { c -> JsonPrimitive(asText(str(c), other::containsMatchIn)) }
    }

    @Test
    fun preview() {
        run("renderInline") { c -> pieces(renderInline(str(c))) }
        run("parseBlocks") { c -> JsonArray(parseBlocks(str(c)).map(::block)) }
    }

    /** The texts the fixtures were made from, the ones of the extension's own test among them. */
    private fun storedTexts(): List<String> {
        val fixture = javaClass.classLoader!!.getResource("fixtures/notes.json")!!.readText()
        return Json.parseToJsonElement(fixture).jsonObject.getValue("readable").jsonArray
            .map { it.jsonObject.getValue("args").jsonArray[0].jsonPrimitive.content }
    }

    private fun randomTexts(): List<String> {
        val random = Random(11)
        val pieces = listOf(
            "a", "b c", " ", "  ", "\n", "\n", "- ", "* ", "1. ", "# ", "> ", "```", "---", "[ ] ", "[x] ", "[]", "**", "==",
            "++", "~~", "_", "*", "`", "\\", "[", "]", "(", ")", "\t", "\r", "\u00a0", "\u2028", "&#65;", "https://a.co/x", "न", "😀",
        )
        return List(2000) { List(random.nextInt(30)) { pieces.random(random) }.joinToString("") }
    }

    @Test
    fun `parse then write gives the same text`() {
        for (text in storedTexts() + randomTexts()) assertEquals(text, writeLines(noteLines(text)))
    }

    @Test
    fun `ticking a box changes one character of that line`() {
        val note = "list\n- [ ] milk\n* [x] bread\n1. [X] eggs\n[ ] tea\n[] rice\n```\n- [ ] code\n```\n- plain\n  [ ] under it"
        fun changed(line: Int) = toggleCheck(note, line).split("\n")[line]
        assertEquals("- [x] milk", changed(1))
        assertEquals("* [ ] bread", changed(2))
        assertEquals("1. [ ] eggs", changed(3))
        assertEquals("[x] tea", changed(4))
        assertEquals("[x] rice", changed(5))
        for (line in listOf(-1, 0, 6, 7, 8, 9, 10, 99)) assertEquals(note, toggleCheck(note, line))
        for (line in 1..4) {
            val after = toggleCheck(note, line)
            assertEquals(note.length, after.length)
            assertEquals(1, note.indices.count { note[it] != after[it] })
        }
    }

    @Test
    fun `20,000 characters are read`() {
        val long = listOf(
            "word ".repeat(4000),
            "\n".repeat(20_000),
            "*".repeat(20_000),
            "[" + "a\\)".repeat(7000) + "](" + "b\\)".repeat(7000) + ")",
            "a](" + "\\)".repeat(10_000),
            "&#65;".repeat(4000),
            "- item\n  more\n".repeat(1400),
        )
        for (text in long) {
            parseBlocks(text).forEach { if (it is Block.Paragraph) renderInline(it.text) }
            countWords(text)
            assertEquals(text, writeLines(noteLines(text)))
        }
    }
}
