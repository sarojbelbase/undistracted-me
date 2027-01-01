package me.undistracted.data.calendar

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockWebServer
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import me.undistracted.data.store.StoreTestBase
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private const val DAY = 24 * 60 * 60 * 1000L

class CalendarRepoTest : StoreTestBase() {
    private val server = MockWebServer()
    private val net = Net()

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    @Test
    fun `the copy in the app until fetched, then fresh for a day, and a bad answer keeps it`() = runBlocking {
        val ws = open()
        val repo = CalendarRepo.of(ws)
        assertTrue(repo.holidays.first().names.isNotEmpty())
        server.enqueue(answer(body = """{"generatedAt":"x","holidays":[{"date":"2027-01-01","name":"New","kind":"international"}]}"""))
        server.enqueue(answer(body = "<html>"))
        val refresher = HolidaysRefresher(ws, net.client, { now }, server.url("/holidays.json"))
        assertTrue(refresher.isDue(now))
        assertNull(refresher.fetch())
        assertFalse(refresher.isDue(now + DAY - 1))
        assertTrue(refresher.isDue(now + DAY))
        refresher.refresh()
        assertEquals(mapOf("2027-01-01" to listOf("New")), repo.holidaysNow().intlNames)
    }
}
