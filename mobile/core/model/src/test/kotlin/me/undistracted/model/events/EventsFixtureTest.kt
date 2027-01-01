package me.undistracted.model.events

import java.time.ZoneOffset
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.put
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Test

private fun text(e: JsonElement) = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content.orEmpty()
private fun event(e: JsonElement) = Event.of(e.jsonObject)
private fun events(e: JsonElement) = e.jsonArray.map(::event)
private fun say(s: String?) = s?.let(::JsonPrimitive) ?: JsonNull
private fun say(b: Boolean) = JsonPrimitive(b)
private fun number(d: Double): JsonElement =
    if (d.isNaN()) JsonObject(mapOf("\$number" to JsonPrimitive("NaN"))) else JsonPrimitive(d)

private fun parts(list: List<TextPart>) = JsonArray(
    list.map { p ->
        buildJsonObject {
            put("text", p.text)
            p.href?.let { put("href", it) }
        }
    },
)

class EventsFixtureTest {
    private fun run(name: String, port: (Fixtures.Case) -> JsonElement) = Fixtures.run("events", name, port)

    @Test
    fun agenda() {
        run("dateOf") { c -> dateOf(text(c.args[0]), c.zone).let { if (it.isNaN()) nanDate() else Fixtures.date(it.toLong()) } }
        run("addDays") { c -> say(addDays(text(c.args[0]), c.args[1].jsonPrimitive.int)) }
        run("keyOf") { c -> say(keyOf(event(c.args[0]))) }
        run("spanOf") { c ->
            val s = spanOf(event(c.args[0]), "2027-01-01", c.zone)
            buildJsonObject {
                put("first", s.first)
                put("last", s.last)
                put("allDay", s.allDay)
                put("start", number(s.start))
                put("end", number(s.end))
                put("days", s.days)
            }
        }
        run("isOver") { c -> say(isOver(event(c.args[0]), c.args[1].jsonPrimitive.long, c.zone)) }
        run("progressOf") { c ->
            progressOf(event(c.args[0]), c.args[1].jsonPrimitive.long, c.zone)?.let(::number) ?: JsonNull
        }
        run("minutesUntil") { c -> number(minutesUntil(event(c.args[0]), c.args[1].jsonPrimitive.long, c.zone)) }
        run("nextToday") { c -> nextToday(events(c.args[0]), c.args[1].jsonPrimitive.long, c.zone)?.json ?: JsonNull }
        run("byDay") { c ->
            JsonArray(
                byDay(events(c.args[0]), "2027-01-01", c.zone, c.args[1].jsonPrimitive.boolean).map { d ->
                    buildJsonObject {
                        put("day", d.day)
                        put("events", JsonArray(d.events.map { it.json }))
                    }
                },
            )
        }
        run("summaryOf") { c -> say(summaryOf(events(c.args[0]), c.args[1].jsonPrimitive.long, c.zone)) }
    }

    private fun nanDate() = JsonObject(mapOf("\$date" to JsonObject(mapOf("\$number" to JsonPrimitive("NaN")))))

    @Test
    fun widgetLabels() {
        run("isPast") { c -> say(isPast(event(c.args[0]), c.now, c.zone)) }
        run("getDateOffset") { c -> say(getDateOffset(c.args[0].jsonPrimitive.int, c.now, c.zone)) }
        run("bucketLabel") { c -> say(bucketLabel(text(c.args[0]), c.now, c.zone)) }
        run("groupEventsByBucket") { c ->
            JsonObject(
                groupEventsByBucket(events(c.args[0]), c.now, c.zone).mapValues { (_, list) -> JsonArray(list.map { it.json }) },
            )
        }
        run("applyDuration") { c ->
            val end = applyDuration(text(c.args[0]), text(c.args[1]), c.args[2].jsonPrimitive.int, c.zone)
            buildJsonObject {
                put("endDate", end.endDate)
                put("endTime", end.endTime)
            }
        }
        run("lengthOf") { c -> say(lengthOf(event(c.args[0]), c.zone)) }
        run("fmt12") { c -> say(fmt12(text(c.args[0]))) }
        run("calcDuration") { c -> say(calcDuration(text(c.args[0]), text(c.args[1]), text(c.args[2]), text(c.args[3]))) }
        run("formatExplicitDate") { c -> say(formatExplicitDate(text(c.args[0]), c.now, c.zone)) }
        run("datePrefixFor") { c -> say(datePrefixFor(text(c.args[0]), c.now, c.zone)) }
        run("whenLabel") { c -> say(whenLabel(event(c.args[0]), c.now, c.zone)) }
        run("isLiveNow") { c -> say(isLiveNow(event(c.args[0]), c.now, c.zone)) }
        run("getNextEventToShow") { c ->
            getNextEventToShow(events(c.args[0]), c.now, c.zone)?.let {
                buildJsonObject {
                    put("event", it.event.json)
                    put("isActive", it.isActive)
                }
            } ?: JsonNull
        }
        run("getTimeUntilEvent") { c -> say(getTimeUntilEvent(event(c.args[0]), c.now, c.zone)) }
        run("formatEventStartTime") { c -> say(formatEventStartTime(event(c.args[0]))) }
        run("humanizeTime") { c ->
            val time = (c.args.getOrNull(1) as? JsonObject)?.get("time")?.let(::text).orEmpty()
            val h = humanizeTime(text(c.args[0]), c.now, c.zone, time)
            buildJsonObject {
                put("compact", h.compact)
                put("full", h.full)
                put("calendar", h.calendar)
                put("direction", h.direction)
                put("isToday", h.isToday)
                put("isTomorrow", h.isTomorrow)
                put("isYesterday", h.isYesterday)
            }
        }
    }

    @Test
    fun google() {
        run("webUrl") { c -> say(webUrl((c.args[0] as? JsonPrimitive)?.takeIf { it.isString }?.content)) }
        run("textParts") { c -> parts(textParts(text(c.args[0]))) }
        run("plainText") { c -> say(plainText(text(c.args[0]))) }
        run("fromGoogle") { c -> fromGoogle(c.args[0].jsonObject) }
    }

    @Test
    fun `a reminder is 5 minutes before a timed event added here`() {
        val zone = ZoneOffset.UTC
        val now = 1_798_761_600_000L // 2027-01-01 00:00 UTC
        val list = listOf(
            Event("2", "Later", "2027-01-01", "09:00", endTime = "10:00"),
            Event("1", "Soon", "2027-01-01", "00:02"),
            Event("3", "Whole day", "2027-01-01"),
            Event("4", "Over", "2026-12-31", "09:00"),
            Event.of(fromGoogle(JsonObject(emptyMap()))).copy(startDate = "2027-01-01", startTime = "09:00"),
        )
        assertEquals(
            listOf(
                Reminder("1_2027-01-01_00:02", now - 3 * 60_000, "Soon", ""),
                Reminder("2_2027-01-01_09:00", now + (9 * 60 - 5) * 60_000L, "Later", "10:00"),
            ),
            reminders(list, now, zone),
        )
    }
}
