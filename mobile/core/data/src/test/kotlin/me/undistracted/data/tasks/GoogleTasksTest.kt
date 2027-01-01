package me.undistracted.data.tasks

import android.content.Intent
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import me.undistracted.data.Problem
import me.undistracted.data.google.GoogleScopes
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.model.tasks.TaskPatch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private val SCOPES = setOf(GoogleScopes.TASKS)

private class Tokens : GoogleTokens {
    var state: TokenState = TokenState.Ok("old", SCOPES)
    var renewed = 0

    override suspend fun token(profileId: String, renew: Boolean): TokenState =
        if (renew) TokenState.Ok("new", SCOPES).also { renewed++ } else state

    override suspend fun signIn() = state
    override suspend fun ask(profileId: String, scope: String) = state
    override suspend fun fromScreen(data: Intent?) = state
}

private class Call(val method: String, val path: String, val token: String?, val body: String)

private fun task(id: String, status: String = "needsAction") = """{"id":"$id","title":"t$id","status":"$status"}"""

/** Two lists, unless [reply] says otherwise. */
private class Google : Dispatcher() {
    val calls: MutableList<Call> = Collections.synchronizedList(mutableListOf())

    @Volatile var reply: (Call) -> MockResponse? = { null }

    override fun dispatch(request: RecordedRequest): MockResponse {
        val call = Call(
            request.method,
            request.url.encodedPath,
            request.headers["Authorization"],
            request.body?.utf8().orEmpty(),
        )
        calls += call
        reply(call)?.let { return it }
        return when {
            call.path == "/users/@me/lists" -> answer(body = """{"items":[{"id":"L1"},{"id":"L2"}]}""")
            call.method == "GET" && call.path == "/lists/L1/tasks" -> answer(body = """{"items":[${task("a")}]}""")
            call.method == "GET" -> answer(body = """{"items":[${task("b", "completed")}]}""")
            call.method == "DELETE" -> answer(204, "")
            call.method == "POST" -> answer(body = """{"id":"real","title":"Milk","status":"needsAction"}""")
            else -> answer(body = "{}")
        }
    }
}

class GoogleTasksTest : StoreTestBase() {
    private val server = MockWebServer()
    private val google = Google()
    private val net = Net()
    private val tokens = Tokens()

    @Before
    fun start() {
        server.dispatcher = google
        server.start()
    }

    @After
    fun stop() = server.close()

    private fun tasks(ws: Workspace) = GoogleTasks(ws, net.client, tokens, { now }, server.url("/"))

    private suspend fun GoogleTasks.list() = state.first().value.orEmpty()

    private suspend fun GoogleTasks.titles() = list().map { it.title }

    @Test
    fun `the tasks of every list are kept for 5 minutes and never in a register`() = runBlocking {
        val ws = open()
        val tasks = tasks(ws)
        assertNull(tasks.refresh(force = false))
        assertEquals(listOf("a" to false, "b" to true), tasks.list().map { it.id to it.completed })
        assertEquals(listOf("L1", "L2"), tasks.list().map { it.listId })
        assertEquals(now, tasks.state.first().at)
        assertEquals(3, google.calls.size)
        now += 5 * 60_000 - 1
        tasks.refresh(force = false)
        assertEquals(3, google.calls.size)
        now++
        tasks.refresh(force = false)
        assertEquals(6, google.calls.size)
        assertTrue(ws.regs.tableNow("tk").isEmpty())
        assertEquals(0, edited)
    }

    @Test
    fun `a 401 renews the token once`() = runBlocking {
        val tasks = tasks(open())
        google.reply = { if (it.token == "Bearer old") answer(401) else null }
        assertNull(tasks.refresh(force = true))
        assertEquals(1, tokens.renewed)
        assertEquals(2, tasks.list().size)
        google.reply = { answer(401) }
        google.calls.clear()
        assertEquals(Problem.SignedOut, tasks.toggle("a"))
        assertEquals(listOf("Bearer old", "Bearer new"), google.calls.map { it.token })
        assertEquals(false, tasks.list().first().completed)
    }

    @Test
    fun `a list that does not answer keeps its rows`() = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        google.reply = { if (it.path == "/lists/L2/tasks") answer(404) else null }
        assertEquals(Problem.Failed, tasks.refresh(force = true))
        assertEquals(listOf("ta", "tb"), tasks.titles())
    }

    @Test
    fun `a list with 100 done tasks comes whole`() = runBlocking {
        val tasks = tasks(open())
        val done = (1..100).joinToString(",") { task("d$it", "completed") }
        google.reply = {
            when (it.path) {
                "/users/@me/lists" -> answer(body = """{"items":[{"id":"L1"}]}""")
                else -> answer(body = """{"items":[$done]}""")
            }
        }
        assertNull(tasks.refresh(force = true))
        assertEquals(100, tasks.list().count { it.completed })
        assertTrue(google.calls.last().path == "/lists/L1/tasks")
    }

    @Test
    fun `add, change, tick and delete are sent to the list of the task`() = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        google.calls.clear()
        assertNull(tasks.add(" Milk ", notes = "", due = "2027-01-05"))
        assertEquals("""{"title":"Milk","due":"2027-01-05T00:00:00.000Z"}""", google.calls.last().body)
        assertEquals("/lists/@default/tasks", google.calls.last().path)
        assertEquals(listOf("real", "a", "b"), tasks.list().map { it.id })
        assertNull(tasks.update("a", TaskPatch(due = "2027-02-01", notes = "")))
        assertEquals("""{"notes":null,"due":"2027-02-01T00:00:00.000Z"}""", google.calls.last().body)
        assertEquals("PATCH", google.calls.last().method)
        assertEquals("/lists/L1/tasks/a", google.calls.last().path)
        assertNull(tasks.update("a", TaskPatch(due = "")))
        assertEquals("""{"due":null}""", google.calls.last().body)
        assertNull(tasks.toggle("b"))
        assertEquals("""{"status":"needsAction","completed":null}""", google.calls.last().body)
        assertEquals("/lists/L2/tasks/b", google.calls.last().path)
        assertNull(tasks.remove("b"))
        assertEquals("DELETE", google.calls.last().method)
        assertEquals(listOf("real", "a"), tasks.list().map { it.id })
    }

    @Test
    fun `a change Google does not take is undone`() = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        val before = tasks.list()
        google.reply = { answer(404) }
        assertEquals(Problem.Failed, tasks.add("Milk"))
        assertEquals(Problem.Failed, tasks.toggle("a"))
        assertEquals(Problem.Failed, tasks.update("a", TaskPatch(title = "other")))
        assertEquals(Problem.Failed, tasks.remove("a"))
        assertEquals(before, tasks.list())
    }

    /** Two ticks of task a, the second made while Google still holds the first. */
    private fun twoQuickTaps(codes: List<Int>) = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        google.calls.clear()
        val release = CountDownLatch(1)
        var answered = 0
        google.reply = {
            release.await(10, TimeUnit.SECONDS)
            answer(codes[answered++], "{}")
        }
        val shown = List(2) { CompletableDeferred<Unit>() }
        val first = async(Dispatchers.IO) { tasks.setDone("a", true) { shown[0].complete(Unit) } }
        shown[0].await()
        val second = async(Dispatchers.IO) { tasks.setDone("a", false) { shown[1].complete(Unit) } }
        shown[1].await()
        assertEquals(false, tasks.list().first().completed)
        release.countDown()
        first.await()
        second.await()
        assertEquals(2, google.calls.size)
        tasks.list().first().completed
    }

    @Test
    fun `two quick taps that Google takes end as the last one`() = assertEquals(false, twoQuickTaps(listOf(200, 200)))

    @Test
    fun `two quick taps that both fail leave the task as Google has it`() =
        assertEquals(false, twoQuickTaps(listOf(404, 404)))

    @Test
    fun `a first tap that fails does not undo the second`() = assertEquals(false, twoQuickTaps(listOf(404, 200)))

    @Test
    fun `a second tap that fails leaves the first`() = assertEquals(true, twoQuickTaps(listOf(200, 404)))

    @Test
    fun `offline a change is refused and nothing goes out`() = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        val before = tasks.list()
        google.calls.clear()
        net.online.up = false
        assertEquals(Problem.Offline, tasks.toggle("a"))
        assertEquals(Problem.Offline, tasks.add("Milk"))
        assertEquals(Problem.Offline, tasks.refresh(force = true))
        assertEquals(before, tasks.list())
        assertTrue(google.calls.isEmpty())
    }

    @Test
    fun `signed out the list goes and without the scope nothing is asked`() = runBlocking {
        val tasks = tasks(open())
        tasks.refresh(force = true)
        google.calls.clear()
        tokens.state = TokenState.Ok("old", emptySet())
        assertEquals(Problem.NoScope, tasks.refresh(force = true))
        assertEquals(2, tasks.list().size)
        tokens.state = TokenState.SignedOut
        assertEquals(Problem.SignedOut, tasks.refresh(force = true))
        assertNull(tasks.state.first().value)
        assertTrue(google.calls.isEmpty())
    }
}
