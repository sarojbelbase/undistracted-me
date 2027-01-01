package me.undistracted.model.time

import java.time.Instant
import java.time.ZonedDateTime
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.put
import me.undistracted.testing.Fixtures
import org.junit.Test

/** The cases of mobile/tools/fixtures/time.mjs, run against the ports. */
class TimeFixtureTest {
    private fun JsonElement.textOrNull(): String? = (this as? JsonPrimitive)?.takeIf { it.isString }?.content
    private fun JsonElement.intOrNull(): Int? = (this as? JsonPrimitive)?.takeIf { !it.isString }?.int
    private fun Fixtures.Case.zonedNow(): ZonedDateTime = Instant.ofEpochMilli(now).atZone(zone)

    private fun typedOptions(json: JsonElement?): TypedOptions {
        val o = json?.jsonObject ?: return TypedOptions()
        fun flag(key: String) = o[key]?.jsonPrimitive?.booleanOrNull
        return TypedOptions(
            clock24 = flag("clock24") ?: true,
            past = flag("past") ?: false,
            monthFirst = flag("monthFirst") ?: true,
            want = o["want"]?.jsonPrimitive?.contentOrNull ?: "datetime",
            title = flag("title") ?: false,
            skip = o["skip"]?.jsonArray?.map { it.jsonPrimitive.content } ?: emptyList(),
        )
    }

    private fun typedJson(r: TypedDate?): JsonElement = if (r == null) JsonNull else buildJsonObject {
        put("date", r.date)
        put("time", r.time)
        put("endTime", r.endTime)
        put("endDate", r.endDate)
        put("dated", r.dated)
        put("spans", JsonArray(r.spans.map { JsonArray(listOf(JsonPrimitive(it.first), JsonPrimitive(it.second))) }))
        put("words", r.words)
    }

    @Test
    fun adToBs() = Fixtures.run("time", "adToBs") { c ->
        adToBs(c.args[0].jsonPrimitive.int, c.args[1].jsonPrimitive.int, c.args[2].jsonPrimitive.int)?.let { JsonPrimitive(it) } ?: JsonNull
    }

    @Test
    fun bsToAd() = Fixtures.run("time", "bsToAd") { c ->
        bsToAd(c.args[0].jsonPrimitive.int, c.args[1].jsonPrimitive.int, c.args[2].jsonPrimitive.int)?.let { JsonPrimitive(it) } ?: JsonNull
    }

    @Test
    fun readTyped() = Fixtures.run("time", "readTyped") { c ->
        typedJson(readTyped(c.args[0].textOrNull(), c.zonedNow(), typedOptions(c.args.getOrNull(1))))
    }

    @Test
    fun readTitle() = Fixtures.run("time", "readTitle") { c ->
        typedJson(readTitle(c.args[0].textOrNull(), c.zonedNow(), typedOptions(c.args.getOrNull(1))))
    }

    @Test
    fun withoutSpans() = Fixtures.run("time", "withoutSpans") { c ->
        val spans = c.args[1].jsonArray.map { pair -> pair.jsonArray.let { it[0].jsonPrimitive.int to it[1].jsonPrimitive.int } }
        JsonPrimitive(withoutSpans(c.args[0].jsonPrimitive.content, spans))
    }

    @Test
    fun formatMoney() = Fixtures.run("time", "formatMoney") { c ->
        val amount = c.args[0].jsonPrimitive.content.toDouble()
        val code = c.args[1].jsonPrimitive.content
        JsonPrimitive(formatMoney(amount, code, c.args.getOrNull(2)?.intOrNull()))
    }

    @Test
    fun formatAmount() = Fixtures.run("time", "formatAmount") { c ->
        JsonPrimitive(formatAmount(c.args[0].jsonPrimitive.content.toDouble(), c.args[1].jsonPrimitive.content))
    }

    @Test
    fun moneySign() = Fixtures.run("time", "moneySign") { c ->
        JsonPrimitive(moneySign(c.args[0].jsonPrimitive.content))
    }

    @Test
    fun getGreeting() = Fixtures.run("time", "getGreeting") { c ->
        val g = getGreeting(c.args[0].jsonPrimitive.int, c.now, c.zone)
        buildJsonObject {
            put("from", g.from)
            put("prefix", g.prefix)
            put("label", g.label)
        }
    }

    @Test
    fun getDateParts() = Fixtures.run("time", "getDateParts") { c ->
        val p = getDateParts(c.args[0].jsonPrimitive.content, c.now, c.zone)
        if (p == null) JsonNull else buildJsonObject {
            put("weekday", p.weekday)
            put("month", p.month)
            put("day", p.day)
            put("year", p.year)
        }
    }

    @Test
    fun buildCalendarData() = Fixtures.run("time", "buildCalendarData") { c ->
        val data = buildCalendarData(c.args[0].jsonPrimitive.content, c.args[1].jsonPrimitive.int, c.now, c.zone)
        buildJsonObject {
            put("label", data.label)
            put("sublabel", data.sublabel)
            put(
                "days",
                JsonArray(
                    data.days.map { day ->
                        buildJsonObject {
                            put("date", day.date?.let { JsonPrimitive(it) } ?: JsonNull)
                            put("isCurrent", day.isCurrent)
                            if (day.hasAdDate) put("adDate", day.adDate?.let { JsonPrimitive(it) } ?: JsonNull)
                        }
                    },
                ),
            )
            put("year", data.year)
            put("month", data.month)
        }
    }

    @Test
    fun otherDate() = Fixtures.run("time", "otherDate") { c ->
        otherDate(c.args[0].jsonPrimitive.content, c.args[1].jsonPrimitive.content)?.let { JsonPrimitive(it) } ?: JsonNull
    }

    @Test
    fun getPeriodLabel() = Fixtures.run("time", "getPeriodLabel") { c ->
        JsonPrimitive(getPeriodLabel(c.args[0].jsonPrimitive.content, c.args[1].jsonPrimitive.int, c.now, c.zone))
    }

    @Test
    fun onDay() = Fixtures.run("time", "onDay") { c ->
        JsonPrimitive(onDay(c.args[0].jsonPrimitive.content, c.args[1].jsonPrimitive.long, c.zone))
    }

    @Test
    fun formatDate() = Fixtures.run("time", "formatDate") { c ->
        JsonPrimitive(formatDate(c.args[0].jsonPrimitive.long, c.now, c.zone))
    }
}
