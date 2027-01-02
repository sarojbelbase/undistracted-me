package me.undistracted.widgets

import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Outline
import android.os.SystemClock
import android.view.View
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.appwidget.composeForPreview
import androidx.test.core.app.ApplicationProvider
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.TimeZone
import kotlin.reflect.KClass
import kotlinx.coroutines.runBlocking
import me.undistracted.design.Look
import me.undistracted.widgets.core.PreviewSender
import me.undistracted.widgets.core.SampleFace
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import org.xmlpull.v1.XmlPullParser

private const val ANDROID = "http://schemas.android.com/apk/res/android"
private const val WIDTH = 640
private const val HEIGHT = 460
private const val LIMIT = 25 * 1024

/**
 * The pictures and lines of the launcher's widget list, and when new ones are sent.
 * `-Pwrite` writes the pictures, else the kept ones are compared.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class PickerPreviewTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val zone = TimeZone.getDefault()

    // The faces with a running clock show the same time in every run.
    @Before
    fun time() {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kathmandu"))
        val at = LocalDateTime.of(2027, 1, 1, 2, 9).atZone(ZoneId.of("Asia/Kathmandu")).toInstant()
        SystemClock.setCurrentTimeMillis(at.toEpochMilli())
    }

    @After
    fun restore() = TimeZone.setDefault(zone)

    private val built get() = WidgetRegistry.all.filter { WidgetRegistry.isBuilt(context, it.spec.type) }

    private fun name(type: String) = "preview_" + type.lowercase()

    @Test
    fun thePicturesAreThoseOfTheFaces() {
        val write = System.getProperty("um.write").toBoolean()
        val folder = File("src/main/res/drawable-nodpi")
        val wrong = mutableListOf<String>()
        for (slot in built) {
            val file = File(folder, name(slot.spec.type) + ".webp")
            val bytes = encode(picture(slot))
            assertTrue("${file.name} is ${bytes.size} bytes", bytes.size < LIMIT)
            if (write) {
                folder.mkdirs()
                file.writeBytes(bytes)
                continue
            }
            val kept = if (file.exists()) BitmapFactory.decodeFile(file.path) else null
            if (kept == null || !kept.sameAs(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))) wrong += file.name
        }
        assertEquals("write them again with -Pwrite", emptyList<String>(), wrong)
    }

    @Test
    fun everyBuiltWidgetHasAPictureAndALine() {
        for (slot in built) {
            val type = slot.spec.type
            val info = context.resources.getIdentifier("widget_info_" + type.lowercase(), "xml", context.packageName)
            val parser = context.resources.getXml(info)
            while (parser.eventType != XmlPullParser.START_TAG) parser.next()
            val picture = parser.getAttributeResourceValue(ANDROID, "previewImage", 0)
            val line = parser.getAttributeResourceValue(ANDROID, "description", 0)
            assertTrue("$type has no previewImage", picture != 0)
            assertEquals(name(type), context.resources.getResourceEntryName(picture))
            assertTrue("$type has no description", line != 0 && context.getString(line).isNotBlank())
            val bytes = context.resources.openRawResource(picture).use { it.readBytes().size }
            assertTrue("$type: $bytes bytes", bytes < LIMIT)
        }
    }

    private var now = 1_800_000_000_000L
    private val sent = mutableListOf<KClass<*>>()
    private var answer: () -> Boolean = { true }
    private val sender = PreviewSender(context, { now }) { sent += it; answer() }
    private val light = Look.of(null)
    private val dark = light.copy(mode = "dark")

    private fun send(look: Look) = runBlocking { sender.send(look) }

    @Test
    fun eachBuiltWidgetIsSentOnceForALook() {
        send(light)
        assertEquals(built.map { it.receiver.kotlin }, sent.toList())
        now += 2 * 3_600_000
        send(light)
        assertEquals(built.size, sent.size)
    }

    @Test
    fun twoChangedLooksInAMinuteSendOnce() {
        send(light)
        now += 60_000
        send(dark)
        assertEquals(built.size, sent.size)
        // An hour later the new look goes out.
        now += 3_600_000
        send(dark)
        assertEquals(2 * built.size, sent.size)
    }

    @Test
    fun aRefusedCallIsTriedLater() {
        answer = { false }
        send(light)
        answer = { true }
        send(light)
        assertEquals(built.size, sent.size)
        now += 3_600_000
        send(light)
        assertEquals(2 * built.size, sent.size)
        now += 3_600_000
        send(light)
        assertEquals(2 * built.size, sent.size)
    }

    @Test
    fun aCallThatFailsDoesNotCrashAndIsTriedLater() {
        answer = { throw IllegalStateException("no") }
        send(light)
        assertEquals(built.size, sent.size)
        answer = { true }
        now += 3_600_000
        send(light)
        assertEquals(2 * built.size, sent.size)
    }

    @Test
    @Config(sdk = [34])
    fun nothingIsSentBelowAndroid15() {
        send(light)
        assertEquals(emptyList<KClass<*>>(), sent.toList())
    }

    @Test
    fun theLauncherGetsTheFullSample() = runBlocking {
        for (slot in built) {
            val views = slot.widget.composeForPreview(context, AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN)
            assertTrue(slot.spec.type, views.apply(context, FrameLayout(context)) is ViewGroup)
        }
    }

    private fun picture(slot: WidgetSlot): Bitmap {
        val size = DpSize((WIDTH / 2).dp, (HEIGHT / 2).dp)
        RuntimeEnvironment.setQualifiers("+w411dp-h891dp-xhdpi")
        val views = WidgetShots.compose(size) { _, _ -> SampleFace(slot.spec, Look.of(null)) }
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val host = FrameLayout(activity)
        host.addView(views.apply(activity, host), FrameLayout.LayoutParams(WIDTH, HEIGHT))
        host.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, WIDTH, HEIGHT, 48f)
        }
        host.clipToOutline = true
        activity.setContentView(host, FrameLayout.LayoutParams(WIDTH, HEIGHT))
        ShadowLooper.idleMainLooper()
        assertEquals(WIDTH to HEIGHT, host.width to host.height)
        val bitmap = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888)
        host.draw(Canvas(bitmap))
        activity.finish()
        return bitmap
    }

    private fun encode(bitmap: Bitmap): ByteArray = ByteArrayOutputStream().also {
        bitmap.compress(Bitmap.CompressFormat.WEBP_LOSSY, 85, it)
    }.toByteArray()
}
