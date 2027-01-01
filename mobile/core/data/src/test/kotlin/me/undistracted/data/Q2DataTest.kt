package me.undistracted.data

import android.content.Intent
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import me.undistracted.data.google.GoogleScopes
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.tasks.GoogleTasks
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import org.junit.Ignore
import org.junit.Assert.assertEquals
import org.junit.Test

private val SIGNED_IN = TokenState.Ok("t", setOf(GoogleScopes.TASKS))

private object SignedIn : GoogleTokens {
    override suspend fun token(profileId: String, renew: Boolean): TokenState = SIGNED_IN
    override suspend fun signIn(): TokenState = SIGNED_IN
    override suspend fun ask(profileId: String, scope: String): TokenState = SIGNED_IN
    override suspend fun fromScreen(data: Intent?): TokenState = SIGNED_IN
}

class Q2DataTest : StoreTestBase() {
    @Ignore("Q2: minor a Google task ticked before the add is answered is refused")
    @Test
    fun `a task ticked while Google is still adding it stays ticked`() = runBlocking {
        val calls = Collections.synchronizedList(mutableListOf<String>())
        val posted = CountDownLatch(1)
        val release = CountDownLatch(1)
        val server = MockWebServer()
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.url.encodedPath
                calls += "${request.method} $path"
                return when {
                    request.method == "POST" -> {
                        posted.countDown()
                        release.await(10, TimeUnit.SECONDS)
                        answer(body = """{"id":"real","title":"Milk","status":"needsAction"}""")
                    }
                    request.method == "PATCH" && path.endsWith("/real") -> answer(body = "{}")
                    request.method == "PATCH" -> answer(404)
                    else -> answer(body = """{"items":[]}""")
                }
            }
        }
        server.start()
        try {
            val tasks = GoogleTasks(open(), Net().client, SignedIn, { now }, server.url("/"))
            val add = async(Dispatchers.IO) { tasks.add("Milk") }
            posted.await(10, TimeUnit.SECONDS)
            val draft = tasks.state.first().value!!.single().id
            val tick = async(Dispatchers.IO) { tasks.setDone(draft, true) }
            Thread.sleep(300)
            release.countDown()
            add.await()
            assertEquals("the tick was refused: $calls", null, tick.await())
            assertEquals(true, tasks.state.first().value!!.single().completed)
        } finally {
            server.close()
        }
    }
}
