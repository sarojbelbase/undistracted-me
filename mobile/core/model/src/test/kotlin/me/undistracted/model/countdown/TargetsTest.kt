package me.undistracted.model.countdown

import java.time.Instant
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import me.undistracted.model.events.Event
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.parseContacts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TargetsTest {
    private val zone = ZoneId.of("UTC")
    private val now = Instant.parse("2027-01-01T12:00:00Z").toEpochMilli()

    private fun json(text: String) = Json.parseToJsonElement(text) as JsonObject

    private fun cd(id: String, date: String, mode: String = "countdown") =
        Countdown(id, "Countdown $id", date, "", "none", mode, JsonObject(emptyMap()))

    private val events = listOf(Event("5", "Old", "2026-12-01"), Event("7", "Call", "2027-01-03", "15:00"))
    private val own = listOf(cd("b", "2027-02-01"), cd("a", "2026-05-01", "since"))

    private fun pick(pin: String?, events: List<Event> = this.events, own: List<Countdown> = this.own) =
        pickTarget(pin?.let(::json), events, own, now, zone)

    @Test
    fun automaticIsTheNextEventThenTheNearestAheadThenSince() {
        assertEquals("Call", pick(null).shown?.title)
        assertEquals("b", pick(null, emptyList()).shown?.id)
        assertTrue(pick(null, emptyList(), own.drop(1)).shown!!.since)
        assertNull(pick(null, emptyList(), emptyList()).shown)
    }

    @Test
    fun aPinWins() {
        assertEquals("b", pick("""{"type":"custom","id":"b"}""").shown?.id)
        assertEquals("Call", pick("""{"type":"event","eventId":7}""", own = own).shown?.title)
        val day = """{"type":"occasion","id":"x","title":"Asha's birthday","nextDate":"2027-01-05T00:00:00.000Z"}"""
        assertEquals("Asha's birthday", pick(day).shown?.title)
        assertEquals("in 4 days", phrase(pick(day).shown!!, now, zone))
    }

    @Test
    fun aGonePinSaysSoAndGoesOnWithAutomatic() {
        for (pin in listOf("""{"type":"custom","id":"zz"}""", """{"type":"event","eventId":99}""")) {
            val pick = pick(pin)
            assertTrue(pick.gone)
            assertEquals("Call", pick.shown?.title)
        }
        // Over is not gone.
        assertEquals(false, pick("""{"type":"event","eventId":5}""").gone)
        assertEquals("Call", pick("""{"type":"task","id":"t","title":"x","due":"bad"}""").shown?.title)
    }

    @Test
    fun theChoicesKeepEventIdsAsNumbersAndLeaveTwinsOut() {
        val twin = Event("b", "Countdown b", "2027-02-01")
        val day = Occasion("manual_1", "Asha", "birthday", 1, 5, "manual", JsonObject(emptyMap()))
        val choices = pinChoices(own, events + twin, listOf(day), now, zone)
        assertEquals(listOf("custom:a", "custom:b", "event:7", "occasion:manual_1"), choices.map { it.key })
        assertEquals("""{"type":"event","eventId":7}""", choices[2].pin.toString())
        assertEquals("occasion:manual_1", pinKey(choices[3].pin))
        assertEquals("Asha's birthday", choices[3].title)
    }

    @Test
    fun contactsBecomeDaysOnce() {
        val person = json(
            """{"resourceName":"people/c1","names":[{"displayName":"Asha"}],
               "birthdays":[{"date":{"month":3,"day":2}},{"date":{"month":3,"day":2}},{"text":"x"}],
               "events":[{"type":"Anniversary","date":{"month":4,"day":1}},{"type":"met","date":{"month":5,"day":1}}]}""",
        )
        assertEquals(
            listOf("people/c1_birthday_0", "people/c1_event_0", "people/c1_event_1"),
            parseContacts(listOf(person)).map { it.text("id") },
        )
        assertEquals(listOf("birthday", "anniversary", "other"), parseContacts(listOf(person)).map { it.text("type") })
    }
}
