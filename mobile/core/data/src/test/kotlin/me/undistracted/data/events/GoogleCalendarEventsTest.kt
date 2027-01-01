package me.undistracted.data.events

import android.content.Intent
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockWebServer
import me.undistracted.data.Problem
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private class Tokens(var state: TokenState = TokenState.Ok("old")) : GoogleTokens {
    override suspend fun token(profileId: String, renew: Boolean) = if (renew) TokenState.Ok("new") else state
    override suspend fun signIn() = state
    override suspend fun ask(profileId: String, scope: String) = state
    override suspend fun fromScreen(data: Intent?) = state
}

private fun item(id: String, type: String = "default") =
    """{"id":"$id","eventType":"$type","summary":"t$id","start":{"date":"2027-01-02"},"end":{"date":"2027-01-03"}}"""

class GoogleCalendarEventsTest : StoreTestBase() {
    private val server = MockWebServer()
    private val net = Net()
    private val tokens = Tokens()

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    private fun refresher(ws: Workspace) =
        GoogleCalendarRefresher(ws, net.client, tokens, { now }, server.url("/events"))

    @Test
    fun `pages are followed, only default events are kept and they stay fresh 15 minutes`() = runBlocking {
        val ws = open()
        server.enqueue(answer(body = """{"items":[${item("a")},${item("b", "birthday")}],"nextPageToken":"p2"}"""))
        server.enqueue(answer(body = """{"items":[${item("c")}]}"""))
        val refresher = refresher(ws)
        assertTrue(refresher.isDue(now))
        assertNull(refresher.fetch())
        assertEquals(listOf("gcal_a", "gcal_c"), EventsRepo.of(ws).googleNow().map { it.id })
        val first = server.takeRequest()
        assertEquals("32", first.url.queryParameter("maxResults"))
        assertEquals("true", first.url.queryParameter("singleEvents"))
        assertEquals("Bearer old", first.headers["Authorization"])
        assertEquals("p2", server.takeRequest().url.queryParameter("pageToken"))
        assertFalse(refresher.isDue(now + 15 * 60_000 - 1))
        assertTrue(refresher.isDue(now + 15 * 60_000))
        assertTrue(refresher.isDue(now - 1))
        assertTrue(ws.regs.tableNow("ev").isEmpty())
    }

    @Test
    fun `a 401 renews the token once`() = runBlocking {
        val ws = open()
        server.enqueue(answer(401))
        server.enqueue(answer(body = """{"items":[${item("a")}]}"""))
        assertNull(refresher(ws).fetch())
        server.takeRequest()
        assertEquals("Bearer new", server.takeRequest().headers["Authorization"])
    }

    @Test
    fun `a failure keeps what was there and no account asks nothing`() = runBlocking {
        val ws = open()
        server.enqueue(answer(body = """{"items":[${item("a")}]}"""))
        server.enqueue(answer(500))
        val refresher = refresher(ws)
        refresher.refresh()
        assertEquals(Problem.Failed, refresher.fetch())
        assertEquals(1, EventsRepo.of(ws).googleNow().size)
        tokens.state = TokenState.SignedOut
        assertEquals(Problem.SignedOut, refresher.fetch())
        assertEquals(2, server.requestCount)
    }
}
