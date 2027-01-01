package me.undistracted.data.google

import kotlinx.coroutines.test.runTest
import me.undistracted.data.net.Net
import me.undistracted.data.net.answer
import me.undistracted.data.net.dropAll
import me.undistracted.sync.DriveFile
import me.undistracted.sync.DriveSaved
import me.undistracted.sync.SyncError
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLog

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class GoogleDriveTest {
    private val server = MockWebServer()
    private val net = Net()
    private val renewals = mutableListOf<Boolean>()
    private var token: String? = "secret-token"
    private val drive by lazy {
        GoogleDrive(net.client, { renew -> renewals += renew; token?.let { if (renew) "$it-2" else it } }, server.url("/"))
    }

    @Before fun start() = server.start()

    @After fun stop() = server.close()

    private fun why(reason: String) = """{"error":{"errors":[{"reason":"$reason"}]}}"""

    private suspend fun code(block: suspend () -> Unit): String? = try {
        block()
        null
    } catch (e: SyncError) {
        e.code
    }

    @Test
    fun listsEveryPage() = runTest {
        server.enqueue(
            answer(body = """{"nextPageToken":"p2","files":[{"id":"1","name":"a","md5Checksum":"m1","modifiedTime":"2027-01-01T00:00:00.000Z"}]}"""),
        )
        server.enqueue(answer(body = """{"files":[{"id":"2","name":"b"}]}"""))
        assertEquals(listOf(DriveFile("1", "a", "m1", 1_798_761_600_000), DriveFile("2", "b", "", 0)), drive.list())

        val first = server.takeRequest()
        assertEquals("GET", first.method)
        assertEquals("/drive/v3/files", first.url.encodedPath)
        assertEquals("appDataFolder", first.url.queryParameter("spaces"))
        assertEquals("1000", first.url.queryParameter("pageSize"))
        assertEquals("nextPageToken,files(id,name,md5Checksum,modifiedTime,size)", first.url.queryParameter("fields"))
        assertNull(first.url.queryParameter("pageToken"))
        assertEquals("Bearer secret-token", first.headers["Authorization"])
        assertNull(first.headers["Origin"])
        assertEquals("p2", server.takeRequest().url.queryParameter("pageToken"))
    }

    @Test
    fun readsAFile() = runTest {
        server.enqueue(answer(body = """{"v":1}"""))
        assertEquals("""{"v":1}""", drive.read("f1"))
        val sent = server.takeRequest()
        assertEquals("/drive/v3/files/f1", sent.url.encodedPath)
        assertEquals("media", sent.url.queryParameter("alt"))
    }

    @Test
    fun aMissingFileIsNull() = runTest {
        server.enqueue(answer(404))
        server.enqueue(answer(404))
        server.enqueue(answer(404))
        assertNull(drive.read("gone"))
        assertNull(drive.update("gone", "{}"))
        drive.remove("gone")
    }

    @Test
    fun createsWithAMultipartBody() = runTest {
        server.enqueue(answer(body = """{"id":"1","md5Checksum":"m1"}"""))
        assertEquals(DriveSaved("1", "m1"), drive.create("um5.a.data.json", """{"v":1,"t":"नमस्ते"}"""))

        val sent = server.takeRequest()
        assertEquals("POST", sent.method)
        assertEquals("/upload/drive/v3/files", sent.url.encodedPath)
        assertEquals("multipart", sent.url.queryParameter("uploadType"))
        assertEquals("id,md5Checksum", sent.url.queryParameter("fields"))
        val type = sent.headers["Content-Type"]!!
        assertTrue(type.startsWith("multipart/related; boundary=um"))
        val edge = type.substringAfter("boundary=")
        val part = { text: String -> "--$edge\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n$text\r\n" }
        val about = """{"name":"um5.a.data.json","parents":["appDataFolder"],"mimeType":"application/json"}"""
        assertEquals(part(about) + part("""{"v":1,"t":"नमस्ते"}""") + "--$edge--", sent.body?.utf8())
    }

    @Test
    fun updatesAndRemoves() = runTest {
        server.enqueue(answer(body = """{"id":"1","md5Checksum":"m2"}"""))
        server.enqueue(answer(204, ""))
        assertEquals(DriveSaved("1", "m2"), drive.update("1", "{}"))
        drive.remove("1")

        val patch = server.takeRequest()
        assertEquals("PATCH", patch.method)
        assertEquals("/upload/drive/v3/files/1", patch.url.encodedPath)
        assertEquals("media", patch.url.queryParameter("uploadType"))
        assertEquals("application/json", patch.headers["Content-Type"])
        assertEquals("{}", patch.body?.utf8())
        val delete = server.takeRequest()
        assertEquals("DELETE", delete.method)
        assertEquals("/drive/v3/files/1", delete.url.encodedPath)
    }

    @Test
    fun a401RenewsTheTokenOnce() = runTest {
        server.enqueue(answer(401))
        server.enqueue(answer(body = "text"))
        assertEquals("text", drive.read("1"))
        assertEquals(listOf(false, true), renewals)
        server.takeRequest()
        assertEquals("Bearer secret-token-2", server.takeRequest().headers["Authorization"])
    }

    @Test
    fun a401TwiceIsSignedOut() = runTest {
        server.enqueue(answer(401))
        server.enqueue(answer(401))
        assertEquals("signed_out", code { drive.read("1") })
        assertEquals(2, server.requestCount)
    }

    @Test
    fun noTokenIsSignedOutWithNoRequest() = runTest {
        token = null
        assertEquals("signed_out", code { drive.list() })
        assertEquals(0, server.requestCount)
    }

    @Test
    fun codesOfTheExtension() = runTest {
        val cases = listOf(
            answer(403, why("storageQuotaExceeded")) to "full",
            answer(400, why("storageQuotaExceeded")) to "full",
            answer(403, why("insufficientFilePermissions")) to "no_access",
            answer(403, why("accessNotConfigured")) to "no_access",
            answer(403, why("userRateLimitExceeded")) to "offline",
            answer(400, why("insufficientPermissions")) to "offline",
            answer(418, "not json") to "offline",
            answer(200, "<html>sign in to this Wi-Fi</html>") to "offline",
        )
        for ((response, expected) in cases) {
            server.enqueue(response)
            assertEquals(expected, code { drive.list() })
        }
    }

    @Test
    fun nothingToListOrCreateIsOffline() = runTest {
        server.enqueue(answer(404))
        server.enqueue(answer(404))
        assertEquals("offline", code { drive.list() })
        assertEquals("offline", code { drive.create("a", "{}") })
    }

    @Test
    fun offlineMakesNoRequest() = runTest {
        net.online.up = false
        assertEquals("offline", code { drive.list() })
        assertEquals(0, server.requestCount)
    }

    @Test
    fun noAnswerIsOffline() = runTest {
        server.dropAll()
        assertEquals("offline", code { drive.list() })
    }

    @Test
    fun nothingInTheLogOrTheErrorHoldsAToken() = runTest {
        server.enqueue(answer(401))
        server.enqueue(answer(401, "secret-token"))
        var error = ""
        try {
            drive.list()
        } catch (e: SyncError) {
            error = e.stackTraceToString()
        }
        val logged = ShadowLog.getLogs().joinToString("\n") { "${it.tag} ${it.msg}" }
        assertFalse((logged + error).contains("secret-token"))
    }
}
