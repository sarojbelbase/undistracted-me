package me.undistracted.widgets.core

import android.os.Looper
import android.widget.RemoteViews
import java.io.File
import java.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import me.undistracted.design.Look
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi", application = TestApp::class)
class FacePicturesTest : CoreTest() {
    private val light = Look.of(null)

    @Before
    fun start() {
        pusher()
        FacePictures.forget()
        folder().deleteRecursively()
    }

    private fun folder() = File(context.cacheDir, "faces")

    private fun get(type: String, look: Look = light, face: FaceSize = FaceSize.Medium) =
        runBlocking { FacePictures.get(context, type, face, look, null, "$type|$face") }

    @Test
    fun aFaceIsDrawnOnceAtItsSize() {
        val before = FacePictures.made
        val first = get("expense")!!
        assertEquals(640 to 300, first.width to first.height)
        assertSame(first, get("expense"))
        assertEquals(before + 1, FacePictures.made)
        // The corners are cut as a launcher cuts them.
        val pixels = IntArray(1)
        first.readPixels(pixels, 0, 0, 1, 1)
        assertEquals(0, pixels[0])
    }

    @Test
    fun aChangedLookAsksForANewOneAndKeepsTheOldMeanwhile() {
        val old = get("tasks")!!
        val dark = light.copy(mode = "dark")
        assertNull(FacePictures.now(context, "tasks", FaceSize.Medium, dark))
        assertSame(old, FacePictures.last("tasks|Medium"))
        assertNotSame(old, get("tasks", dark))
    }

    @Test
    fun itComesBackFromTheDiskAndADamagedFileIsDrawnAgain() {
        get("notes")
        val file = folder().listFiles()!!.single()
        FacePictures.forget()
        val before = FacePictures.made
        assertNotNull(get("notes"))
        assertEquals(before, FacePictures.made)

        FacePictures.forget()
        file.writeText("not a picture")
        assertNotNull(get("notes"))
        assertEquals(before + 1, FacePictures.made)
    }

    @Test
    fun aFullMemoryIsSurvived() {
        val looks = listOf("paper", "glass", "retro", "solid").flatMap { style ->
            listOf("light", "dark").map { light.copy(cardStyle = style, mode = it) }
        }
        for (look in looks) for (type in listOf("expense", "tasks", "notes", "pocket")) {
            assertNotNull(get(type, look, FaceSize.Large))
        }
    }

    @Test
    fun aClockIsNotKeptOnDisk() {
        assertNotNull(get("clock"))
        assertTrue(folder().listFiles().isNullOrEmpty())
    }

    @Test
    fun aBrokenFaceGivesNoPicture() {
        assertNull(get("weather"))
        // It is tried once more on the main thread, which has to be free for that.
        val tried = CoroutineScope(Dispatchers.Default).async {
            FacePictures.picture(context, "tasks", RemoteViews(context.packageName, 0), FaceSize.Small, light)
        }
        while (!tried.isCompleted) shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(100))
        assertNull(runBlocking { tried.await() })
    }

    @Test
    fun theShapeClosestToABoxIsTaken() {
        assertEquals(FaceSize.Small, FaceSize.nearest(170f, 132f))
        assertEquals(FaceSize.Medium, FaceSize.nearest(320f, 140f))
        assertEquals(FaceSize.Large, FaceSize.nearest(300f, 280f))
        assertEquals(FaceSize.Small, FaceSize.nearest(150f, 140f))
    }
}
