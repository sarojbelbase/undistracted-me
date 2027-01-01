package me.undistracted.data.google

import kotlinx.coroutines.test.runTest
import me.undistracted.data.Problem
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class GoogleUserInfoTest {
    private val server = MockWebServer()
    private val net = Net()

    @Before fun start() = server.start()

    @After fun stop() = server.close()

    @Test
    fun accountIdIsTheOneOfTheExtension() {
        assertEquals("gcec43795602024c2", accountId(" Test@Example.com "))
    }

    @Test
    fun readsNameAddressAndPicture() = runTest {
        server.enqueue(answer(body = """{"name":"Test","email":"test@example.com","picture":"https://example.com/p","id":"1"}"""))
        val user = userInfo(net.client, "t", server.url("/")).value
        assertEquals(UserInfo("Test", "test@example.com", "https://example.com/p"), user)
        assertFalse(user.toString().contains("example"))
        val request = server.takeRequest()
        assertEquals("/oauth2/v2/userinfo", request.url.encodedPath)
        assertEquals("Bearer t", request.headers["Authorization"])
    }

    @Test
    fun anAnswerWithoutAnAddressIsAProblem() = runTest {
        server.enqueue(answer(body = "<html>"))
        val got = userInfo(net.client, "t", server.url("/"))
        assertNull(got.value)
        assertEquals(Problem.Failed, got.problem)
    }
}
