package me.undistracted.widgets

import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithText
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.countdown.removeCountdown
import me.undistracted.data.countdown.saveCountdown
import me.undistracted.data.countdown.countdownSourcesNow
import me.undistracted.model.countdown.Countdown
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.countdown.CountData
import me.undistracted.widgets.countdown.CountdownWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class CountdownWidgetTest : SettingsTest() {
    private val key = WidgetKey("countdown", "home", "countdown", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    private fun at(text: String) = LocalDateTime.parse(text).atZone(zone).toInstant().toEpochMilli()
    private val noon = at("2027-01-01T12:00:00")

    private fun cd(id: String, title: String, date: String, time: String = "", mode: String = "countdown", repeat: String = "none") =
        Countdown(id, title, date, time, repeat, mode, JsonObject(emptyMap()))

    private fun save(vararg all: Countdown) = runBlocking { all.forEach { ws.saveCountdown(it) } }

    private fun data(time: Long = noon): CountData = runBlocking { CountdownWidget.data(ws, key, time, zone) }

    private fun next(time: Long = noon): Long = runBlocking { CountdownWidget.nextChange(ws, key, time, zone) }

    private fun pin(json: Map<String, String>?) = runBlocking {
        ws.countdowns.setPin("countdown", json?.let { map -> JsonObject(map.mapValues { JsonPrimitive(it.value) }) })
    }

    @Test
    fun pictures() = WidgetShots.sheet(CountdownWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(CountdownWidget)

    @Test
    fun aDayAheadInWordsAndInTheLastDayAClock() {
        save(cd("cd_1", "Summer trip", "2027-01-05", "09:00"))
        val far = data()
        assertEquals(listOf("4", "days until", "9:00 AM · Jan 5", "0"), listOf(far.big, far.unit, far.date, "${far.until}"))
        // More than a day off the words change at midnight.
        assertEquals(at("2027-01-02T00:00:00"), next())
        val target = at("2027-01-05T09:00:00")
        assertEquals(target, data(target - 3_600_000).until)
        assertEquals(target, next(target - 3_600_000))
        // At the moment itself and after it, when it is the pinned one.
        pin(mapOf("type" to "custom", "id" to "cd_1"))
        assertEquals("Now", data(target).big)
        assertEquals(0L, data(target).until)
        assertEquals("Over", data(target + 3 * 86_400_000L).big)
    }

    @Test
    fun aRepeatingOneJumpsOnAndAPastOneCountsUp() {
        save(cd("cd_1", "Rent", "2026-12-05", repeat = "monthly"))
        assertEquals("Jan 5", data().date)
        save(cd("cd_1", "Rent", "2024-01-01", mode = "since"))
        val since = data()
        assertEquals(listOf("3", "years since", true), listOf(since.big, since.unit, since.since))
    }

    @Test
    fun nothingThenTheNextOneThenThePinnedOne() {
        assertTrue(data().empty)
        save(cd("cd_1", "Later", "2027-03-01"), cd("cd_2", "Sooner", "2027-02-01"))
        assertEquals("Sooner", data().title)
        pin(mapOf("type" to "custom", "id" to "cd_1"))
        assertEquals("Later", data().title)
        runBlocking { ws.removeCountdown("cd_1") }
        val gone = data()
        assertEquals("Sooner" to true, gone.title to gone.gone)
    }

    @Test
    fun aCountdownIsAlsoAnEventWithTheSameId() {
        save(cd("cd_1", "Trip", "2027-02-01"))
        val events = runBlocking { ws.countdownSourcesNow().events }
        assertEquals(listOf("cd_1"), events.map { it.id })
        runBlocking { ws.removeCountdown("cd_1") }
        assertTrue(runBlocking { ws.countdownSourcesNow().events }.isEmpty())
    }

    @Test
    fun theSettingsPickOneOrLeaveItToTheNext() {
        save(cd("cd_1", "Later", "2099-03-01"), cd("cd_2", "Sooner", "2099-02-01"))
        page("countdown")
        ready(hasContentDescription("Countdown to"))
        select("Countdown to", "Later · Mar 1")
        val stored = written("k/countdown_pinned_")
        assertTrue(stored.values.single().contains("cd_1"))
        select("Countdown to", "Automatic")
        settle { runBlocking { ws.countdowns.pin("countdown").first() } == null }
    }

    @Test
    fun aPinThatIsGoneSaysSo() {
        save(cd("cd_2", "Sooner", "2099-02-01"))
        pin(mapOf("type" to "custom", "id" to "cd_gone"))
        page("countdown")
        ready(hasText("That one is gone"))
        compose.onNodeWithText("Pick one of yours").assertDoesNotExist()
    }
}
