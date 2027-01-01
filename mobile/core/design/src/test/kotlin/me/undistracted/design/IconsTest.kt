package me.undistracted.design

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class IconsTest {
    private val context = testContext()

    @Test
    fun everyNameResolvesAndInflates() {
        // 105 names of design.md section 10 plus PocketIcon, MediaIcon, WatcherIcon, GoogleIcon and SpotifyIcon.
        assertEquals(110, UmIcons.all.size)
        for ((name, id) in UmIcons.all) {
            assertNotNull("$name does not inflate", context.getDrawable(id))
        }
    }

    @Test
    fun namesOfTheCustomAndBrandMarksArePresent() {
        for (name in listOf("PocketIcon", "MediaIcon", "WatcherIcon", "GoogleIcon", "SpotifyIcon", "WalletFill", "XLg")) {
            assertTrue("$name is missing", UmIcons.all.containsKey(name))
        }
    }

    @Test
    fun noIconIsEmptyAt24Dp() {
        for ((name, id) in UmIcons.all) {
            val bitmap = Bitmap.createBitmap(24, 24, Bitmap.Config.ARGB_8888)
            context.getDrawable(id)!!.apply {
                setBounds(0, 0, 24, 24)
                draw(Canvas(bitmap))
            }
            var dark = 0
            for (x in 0 until 24) for (y in 0 until 24) {
                val p = bitmap.getPixel(x, y)
                if (Color.alpha(p) >= 128 && Color.red(p) < 128 && Color.green(p) < 128 && Color.blue(p) < 128) dark++
            }
            assertTrue("$name has $dark dark pixels, expected at least 5", dark >= 5)
        }
    }

    @Test
    fun sheetOfAllIconsDraws() {
        val columns = 12
        val rows = (UmIcons.all.size + columns - 1) / columns
        val sheet = Bitmap.createBitmap(columns * 24, rows * 24, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        UmIcons.all.values.forEachIndexed { index, id ->
            val left = (index % columns) * 24
            val top = (index / columns) * 24
            context.getDrawable(id)!!.apply {
                setBounds(left, top, left + 24, top + 24)
                draw(canvas)
            }
        }
        assertEquals(columns * 24, sheet.width)
    }
}
