package me.undistracted.data.net

import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.test.runTest
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import okhttp3.HttpUrl
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLog

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ApiClientTest {
    @get:Rule val folder = TemporaryFolder()
    private val server = MockWebServer()
    private val net by lazy { Net(folder.newFolder()) }

    @Before fun start() = server.start()

    @After fun stop() = server.close()

    private fun url(path: String = "/x"): HttpUrl = server.url(path)

    private suspend fun get(path: String = "/x", maxAge: Duration = Duration.ZERO, token: String? = null) =
        net.client.get(url(path), maxAge, token)

    @Test
    fun givesTheBodyAndWhenItCame() = runTest {
        server.enqueue(answer(body = "hello"))
        assertEquals(Loadable("hello", net.clock.time, null), get())
    }

    @Test
    fun saysWhoItIsAndSendsNoOrigin() = runTest {
        server.enqueue(answer())
        get()
        val sent = server.takeRequest()
        assertEquals("UndistractedMe-Android/1.0", sent.headers["User-Agent"])
        assertNull(sent.headers["Origin"])
        assertNull(sent.headers["Authorization"])
    }

    @Test
    fun sendsTheToken() = runTest {
        server.enqueue(answer())
        get(token = "secret-token")
        assertEquals("Bearer secret-token", server.takeRequest().headers["Authorization"])
    }

    @Test
    fun coordinatesLeaveWithTwoDecimals() = runTest {
        server.enqueue(answer())
        server.enqueue(answer())
        get("/w?latitude=27.70171&longitude=85.3206&q=27.70171")
        get("/w?lat=-0.1257&lon=-74.006")
        val first = server.takeRequest().url
        assertEquals("27.70", first.queryParameter("latitude"))
        assertEquals("85.32", first.queryParameter("longitude"))
        assertEquals("27.70171", first.queryParameter("q"))
        val second = server.takeRequest().url
        assertEquals("-0.13", second.queryParameter("lat"))
        assertEquals("-74.01", second.queryParameter("lon"))
    }

    @Test
    fun offlineMakesNoRequest() = runTest {
        net.online.up = false
        assertEquals(Loadable<String>(null, null, Problem.Offline), get())
        assertEquals(Problem.Offline, net.client.send("POST", url(), "{}").problem)
        assertEquals(0, server.requestCount)
    }

    @Test
    fun aFreshSavedAnswerIsNotAskedForAgain() = runTest {
        server.enqueue(answer(body = "one", headers = arrayOf("Cache-Control", "no-store")))
        server.enqueue(answer(body = "two"))
        val at = net.clock.time
        get(maxAge = 30.minutes)
        net.clock.pass(29 * 60_000)
        assertEquals(Loadable("one", at, null), get(maxAge = 30.minutes))
        assertEquals(1, server.requestCount)
        net.clock.pass(2 * 60_000)
        assertEquals(Loadable("two", net.clock.time, null), get(maxAge = 30.minutes))
        assertEquals(2, server.requestCount)
    }

    @Test
    fun offlineShowsTheSavedAnswer() = runTest {
        server.enqueue(answer(body = "one"))
        val at = net.clock.time
        get(maxAge = 30.minutes)
        net.online.up = false
        assertEquals(Loadable("one", at, Problem.Offline), get(maxAge = 30.minutes))
        net.clock.pass(60 * 60_000)
        assertEquals(Loadable("one", at, Problem.Offline), get(maxAge = 30.minutes))
    }

    @Test
    fun aFailedCallShowsTheSavedAnswer() = runTest {
        server.enqueue(answer(body = "one"))
        server.enqueue(answer(500, "broken"))
        val at = net.clock.time
        get()
        net.clock.pass(1)
        assertEquals(Loadable("one", at, Problem.Failed), get())
    }

    @Test
    fun answersForATokenAreNeverSaved() = runTest {
        server.enqueue(answer(body = "mine"))
        server.enqueue(answer(500))
        get(maxAge = 30.minutes, token = "first")
        assertEquals(Loadable<String>(null, null, Problem.Failed), get(maxAge = 30.minutes, token = "second"))
        assertEquals(2, server.requestCount)
    }

    @Test
    fun retryAfter7WaitsSevenSeconds() = runTest {
        server.enqueue(answer(429, "", "Retry-After", "7"))
        server.enqueue(answer())
        assertEquals(Problem.Failed, get().problem)
        net.clock.pass(6_999)
        assertEquals(Problem.Failed, get().problem)
        assertEquals(1, server.requestCount)
        net.clock.pass(1)
        assertEquals("ok", get().value)
    }

    @Test
    fun serverTroubleHoldsTheHostFor30Seconds() = runTest {
        server.enqueue(answer(503))
        server.enqueue(answer())
        assertEquals(Problem.Failed, get().problem)
        net.clock.pass(29_999)
        assertEquals(Problem.Failed, get().problem)
        assertEquals(1, server.requestCount)
        net.clock.pass(1)
        assertEquals("ok", get().value)
    }

    @Test
    fun noAnswerIsOfflineAndHolds() = runTest {
        val line = server.dropAll()
        assertEquals(Problem.Offline, get().problem)
        line.up = true
        val tries = line.tries
        assertEquals(Problem.Offline, get().problem)
        assertEquals(tries, line.tries)
        net.clock.pass(30_000)
        assertEquals("ok", get().value)
    }

    @Test
    fun comingBackOnlineAsksAtOnce() = runTest {
        server.enqueue(answer(500))
        server.enqueue(answer())
        get()
        net.online.up = false
        get()
        net.online.up = true
        assertEquals("ok", get().value)
    }

    @Test
    fun slowAnswersEndAtTheTimeout() = runTest {
        server.enqueue(MockResponse.Builder().onResponseStart(SocketEffect.Stall).build())
        assertEquals(Problem.Offline, net.client.get(url(), Duration.ZERO, timeout = 200.milliseconds).problem)
    }

    @Test
    fun refusalsHaveTheirOwnWords() = runTest {
        fun why(reason: String) = """{"error":{"errors":[{"reason":"$reason"}]}}"""
        server.enqueue(answer(401))
        server.enqueue(answer(403, why("insufficientPermissions")))
        server.enqueue(answer(403, why("storageQuotaExceeded")))
        server.enqueue(answer(403, why("userRateLimitExceeded")))
        server.enqueue(answer(404, "not json"))
        assertEquals(Problem.SignedOut, get(token = "t").problem)
        assertEquals(Problem.NoScope, get(token = "t").problem)
        assertEquals(Problem.Full, get(token = "t").problem)
        assertEquals(Problem.Failed, get(token = "t").problem)
        assertEquals(Problem.Failed, get(token = "t").problem)
    }

    @Test
    fun sendPassesTheBodyOnAndSavesNothing() = runTest {
        server.enqueue(answer(body = "done"))
        server.enqueue(answer(body = ""))
        assertEquals("done", net.client.send("POST", url(), """{"a":1}""", token = "t").value)
        val sent = server.takeRequest()
        assertEquals("POST", sent.method)
        assertEquals("""{"a":1}""", sent.body?.utf8())
        assertEquals("application/json", sent.headers["Content-Type"])
        assertEquals("", net.client.send("POST", url()).value)
    }

    @Test
    fun nothingInTheLogHoldsAToken() = runTest {
        server.enqueue(answer(401, "secret-token"))
        server.enqueue(answer(500, "secret-token"))
        get(token = "secret-token")
        get(token = "secret-token")
        server.dropAll()
        net.clock.pass(300_000)
        get(token = "secret-token")
        val logged = ShadowLog.getLogs().joinToString("\n") { "${it.tag} ${it.msg} ${it.throwable?.stackTraceToString()}" }
        assertFalse(logged.contains("secret-token"))
    }
}
