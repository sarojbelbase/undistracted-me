package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

private val JsonElement.text get() = jsonPrimitive.content

private const val NOW = 1798800000000
private const val ME = "aaaaaaaaaaaa"

/** Every case is what the extension's own readLocal and recordEdits gave for the same change. */
class EditsGoldenTest {
    private val never: (String, JsonElement?) -> Boolean = { _, _ -> false }

    @Test
    fun editsLikeJs() = Fixtures.run("edits", "record") { c ->
        val ops = c.args[3].jsonArray.map { it.jsonObject }
        val device = c.args[4].text
        val now = c.args[5].jsonPrimitive.long
        // The start state is the JS one: it is part of what came out, so read it from there.
        val start = startOf(c.args[0].text)
        val isDefault = defaultRule(APP, WIDGETS)
        val puts = mutableListOf<Put>()
        for (op in ops) {
            when {
                "put" in op -> puts += Put(op.getValue("put").text, op.getValue("value"))
                "remove" in op -> puts += Put(op.getValue("remove").text, null, remove = true)
                else -> {
                    val after = start + applyEdit(start, puts, now, device, isDefault)
                    orderPut(
                        after,
                        op.getValue("arrange").text,
                        op.getValue("ids").jsonArray.map { it.text },
                        op.getValue("newestFirst").jsonPrimitive.boolean,
                    )?.let { puts += it }
                }
            }
        }
        val changed = applyEdit(start, puts, now, device, isDefault)
        JsonObject(
            mapOf(
                "start" to JsonObject(start.mapValues { it.value.raw }),
                "changed" to JsonObject(changed.mapValues { JsonPrimitive(JsJson.write(it.value.raw)) }),
            ),
        )
    }

    @Test
    fun knowsDefaultsLikeJs() = Fixtures.run("edits", "isDefault") { c ->
        val rule = defaultRule(c.args[1].jsonObject, c.args[2].jsonObject)
        JsonArray(c.args[0].jsonArray.map { JsonPrimitive(rule(it.jsonArray[0].text, it.jsonArray[1])) })
    }

    @Test
    fun theLastPutOfAPathCounts() {
        val out = applyEdit(
            emptyMap(),
            listOf(Put("n/w/1", note("a")), Put("s/b", JsonPrimitive(1)), Put("n/w/1", note("ab"))),
            NOW,
            ME,
            never,
        )
        val stamp = Stamps.make(NOW, 1, ME)
        assertEquals("""["$stamp",{"id":"1","text":"ab"},{"$ME":1}]""", JsJson.write(out.getValue("n/w/1").raw))
        assertEquals(Stamps.make(NOW, 2, ME), out.getValue("s/b").stamp)
    }

    @Test
    fun removingWhatIsNotThereDoesNothing() {
        val out = applyEdit(emptyMap(), listOf(Put("tk/1", null, remove = true)), NOW, ME, never)
        assertEquals(emptyMap<String, Reg>(), out)
    }

    /** A note without a value would read as removed: it takes `remove` to remove one. */
    @Test
    fun aNoteIsNotRemovedByMistake() {
        assertThrows(IllegalArgumentException::class.java) {
            applyEdit(emptyMap(), listOf(Put("n/w/1", null)), NOW, ME, never)
        }
    }

    private fun note(text: String) = JsonObject(mapOf("id" to JsonPrimitive("1"), "text" to JsonPrimitive(text)))

    private fun startOf(name: String): Regs = STARTS.getValue(name)

    private companion object {
        val FILE = JsJson.parse(
            EditsGoldenTest::class.java.getResourceAsStream("/fixtures/edits.json")!!.use { it.readBytes().decodeToString() },
        ).jsonObject
        val STARTS: Map<String, Regs> = FILE.getValue("record").jsonArray.associate { e ->
            val c = e.jsonObject
            c.getValue("args").jsonArray[0].text to
                c.getValue("out").jsonObject.getValue("start").jsonObject.mapValues { Reg(it.value.jsonArray) }
        }
        val DEFAULTS = FILE.getValue("isDefault").jsonArray[0].jsonObject.getValue("args").jsonArray
        val APP = DEFAULTS[1].jsonObject
        val WIDGETS = DEFAULTS[2].jsonObject
    }
}
