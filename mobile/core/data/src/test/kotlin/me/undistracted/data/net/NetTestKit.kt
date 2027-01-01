package me.undistracted.data.net

import java.io.File
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import mockwebserver3.SocketEffect
import okhttp3.Headers.Companion.headersOf

class FakeClock(var time: Long = 1_800_000_000_000) : Clock {
    override fun now() = time
    fun pass(ms: Long) {
        time += ms
    }
}

class FakeOnline(var up: Boolean = true) : Online {
    override fun isOnline() = up
}

class Net(cacheDir: File? = null) {
    val clock = FakeClock()
    val online = FakeOnline()
    val client = ApiClient(online, "1.0", cacheDir, clock)
}

fun answer(code: Int = 200, body: String = "ok", vararg headers: String) =
    MockResponse(code = code, headers = headersOf(*headers), body = body)

/** A server that drops every line until [up]. OkHttp may try more than once by itself. */
class Line(var up: Boolean = false) : Dispatcher() {
    var tries = 0

    override fun dispatch(request: RecordedRequest): MockResponse {
        tries++
        if (up) return answer()
        return MockResponse.Builder().onResponseStart(SocketEffect.ShutdownConnection).build()
    }
}

fun MockWebServer.dropAll() = Line().also { dispatcher = it }
