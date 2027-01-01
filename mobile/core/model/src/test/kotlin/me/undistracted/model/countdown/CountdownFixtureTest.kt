package me.undistracted.model.countdown

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Test

class CountdownFixtureTest {
    private fun countdown(c: Fixtures.Case, i: Int = 0) = Countdown.read(c.args[i].jsonObject)!!

    private fun list(c: Fixtures.Case, i: Int) = c.args[i].jsonArray.map { Countdown.read(it.jsonObject)!! }

    private fun ms(c: Fixtures.Case, i: Int, fallback: Long = c.now) = c.args.getOrNull(i)?.jsonPrimitive?.long ?: fallback

    private fun obj(vararg pairs: Pair<String, JsonElement>) = JsonObject(pairs.toMap())

    private fun resolved(target: JsonElement, clear: Boolean) = obj("target" to target, "shouldClearPin" to JsonPrimitive(clear))

    private fun snapshot(pinned: JsonObject, nextDate: Long) = obj(
        "title" to pinned.getValue("title"),
        "nextDate" to Fixtures.date(nextDate),
        "isEvent" to JsonPrimitive(false),
        "isGcal" to JsonPrimitive(false),
        "id" to pinned.getValue("id"),
        "mode" to JsonPrimitive("countdown"),
    )

    @Test
    fun modeOf() = Fixtures.run("countdown", "modeOf") { c -> JsonPrimitive(modeOf(countdown(c), c.now, c.zone)) }

    @Test
    fun getNextOccurrence() = Fixtures.run("countdown", "getNextOccurrence") { c ->
        Fixtures.date(nextOccurrence(countdown(c), c.now, c.zone))
    }

    @Test
    fun formatCountdown() = Fixtures.run("countdown", "formatCountdown") { c ->
        val r = remaining(ms(c, 0), ms(c, 1))
        obj(
            "days" to JsonPrimitive(r.days),
            "hours" to JsonPrimitive(r.hours),
            "minutes" to JsonPrimitive(r.minutes),
            "totalSeconds" to JsonPrimitive(r.totalSeconds),
        )
    }

    @Test
    fun formatSince() = Fixtures.run("countdown", "formatSince") { c ->
        val r = elapsed(ms(c, 0), ms(c, 1))
        obj(
            "days" to JsonPrimitive(r.days),
            "hours" to JsonPrimitive(r.hours),
            "minutes" to JsonPrimitive(r.minutes),
            "months" to JsonPrimitive(r.months),
            "years" to JsonPrimitive(r.years),
            "totalSeconds" to JsonPrimitive(r.totalSeconds),
        )
    }

    @Test
    fun spanTo() = Fixtures.run("countdown", "spanTo") { c -> JsonPrimitive(spanTo(ms(c, 0), ms(c, 1))) }

    @Test
    fun resolveCustomTarget() = Fixtures.run("countdown", "resolveCustomTarget") { c ->
        val pinned = c.args[0].jsonObject
        val id = pinned.getValue("id").jsonPrimitive.content
        val r = resolveCustomTarget(id, list(c, 1), c.now, c.zone)
        val t = r.target
        resolved(
            if (t == null) JsonNull else obj(
                "title" to JsonPrimitive(t.title),
                "nextDate" to Fixtures.date(t.nextDate),
                "startTime" to JsonPrimitive(t.startTime),
                "isEvent" to JsonPrimitive(false),
                "isGcal" to JsonPrimitive(false),
                "id" to JsonPrimitive(t.id),
                "repeat" to JsonPrimitive(t.repeat),
                "mode" to JsonPrimitive(t.mode),
            ),
            r.shouldClearPin,
        )
    }

    @Test
    fun resolveTaskTarget() = Fixtures.run("countdown", "resolveTaskTarget") { c ->
        val p = c.args[0].jsonObject
        val r = resolveTaskTarget(
            p.getValue("id").jsonPrimitive.content,
            p.getValue("title").jsonPrimitive.content,
            p.getValue("due").jsonPrimitive.content,
        )
        resolved(r.target?.let { snapshot(p, it.nextDate) } ?: JsonNull, r.shouldClearPin)
    }

    @Test
    fun resolveOccasionTarget() = Fixtures.run("countdown", "resolveOccasionTarget") { c ->
        val p = c.args[0].jsonObject
        val r = resolveOccasionTarget(
            p.getValue("id").jsonPrimitive.content,
            p.getValue("title").jsonPrimitive.content,
            p.getValue("nextDate").jsonPrimitive.content,
        )
        resolved(r.target?.let { snapshot(p, it.nextDate) } ?: JsonNull, r.shouldClearPin)
    }
}
