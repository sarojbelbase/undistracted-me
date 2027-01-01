package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

private fun regs(e: JsonElement): Regs = e.jsonObject.mapValues { Reg(it.value.jsonArray) }
private fun json(regs: Regs) = JsonObject(regs.mapValues { it.value.raw })
private val JsonElement.text get() = jsonPrimitive.content
private val JsonElement.textOrNull get() = if (this is JsonNull) null else text
private fun strings(list: List<String>) = JsonArray(list.map(::JsonPrimitive))

/** Every case is what the extension's own merge.js gave. */
class MergeGoldenTest {
    private fun port(name: String, port: (Fixtures.Case) -> JsonElement) = Fixtures.run("merge", name, port)

    @Test
    fun joinsLikeJs() = port("join") { c ->
        val a = regs(c.args[0])
        val b = regs(c.args[1])
        val out = json(Merge.join(a, b))
        assertEquals("join changed its input", c.args[0], json(a))
        assertEquals("join changed its input", c.args[1], json(b))
        out
    }

    /** The bytes count too: ties between two devices are settled by this text. */
    @Test
    fun writesJoinedRegistersLikeJs() = port("written") { c ->
        JsonObject(Merge.join(regs(c.args[0]), regs(c.args[1])).mapValues { JsonPrimitive(JsJson.write(it.value.raw)) })
    }

    @Test
    fun ordersLikeJs() = port("orderedIds") { c ->
        strings(Merge.orderedIds(regs(c.args[0]), c.args[1].text, c.args[2].jsonPrimitive.boolean))
    }

    @Test
    fun forgetsLikeJs() = port("forgetOld") { c -> json(Merge.forgetOld(regs(c.args[0]), c.args[1].jsonPrimitive.long)) }

    @Test
    fun givesBackTheSameMapWhenNothingIsOld() {
        val here = mapOf("s/a" to Reg(JsonArray(listOf(JsonPrimitive(Stamps.make(5, 1, "d")), JsonPrimitive(1)))))
        assertSame(here, Merge.forgetOld(here, Merge.KEEP_REMOVED_MS * 3))
    }

    @Test
    fun recordsEditsLikeJs() = port("recordEdits") { c ->
        val own = c.args[1].jsonObject
        val options = c.args[2].jsonObject
        val defaults = c.args.getOrNull(3)?.jsonArray?.map { it.text }.orEmpty()
        val local = Local(
            values = own.getValue("values").jsonObject,
            covered = own.getValue("covered").jsonArray.map { it.text },
            lists = own.getValue("lists").jsonArray.map { e ->
                val list = e.jsonObject
                Listed(
                    list.getValue("at").text,
                    list.getValue("ids").jsonArray.map { it.text },
                    list["newestFirst"]?.jsonPrimitive?.boolean ?: false,
                )
            },
            isDefault = { path, _ -> path in defaults },
        )
        val out = Merge.recordEdits(
            regs(c.args[0]),
            local,
            options.getValue("device").text,
            options.getValue("now").jsonPrimitive.long,
        )
        JsonObject(mapOf("regs" to json(out.regs), "changed" to strings(out.changed)))
    }

    @Test
    fun makesStampsLikeJs() = port("makeStamp") { c ->
        JsonPrimitive(Stamps.make(c.args[0].jsonPrimitive.long, c.args[1].jsonPrimitive.int, c.args[2].text))
    }

    @Test
    fun readsStampTimeLikeJs() = port("stampTime") { c -> JsonPrimitive(Stamps.time(c.args[0].text)) }

    @Test
    fun oldestStampsLikeJs() = port("oldest") { c ->
        val ms = c.args.getOrNull(1)?.jsonPrimitive?.long ?: 0
        JsonPrimitive(Stamps.oldest(c.args[0].text, ms))
    }

    @Test
    fun stampsABatchLikeJs() = port("stamper") { c ->
        val stamper = Stamper(c.args[0].jsonPrimitive.long, c.args[1].text)
        strings(c.args[2].jsonArray.map { stamper.next(it.textOrNull) })
    }
}
