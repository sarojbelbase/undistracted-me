package me.undistracted.widgets.core

import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.BreakIterator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36])
class ShapeAndFitTest {

    @Test
    fun shapeAtEachBorder() {
        val cases = listOf(
            Triple(48, 48, Shape.Tile), Triple(119, 119, Shape.Tile),
            Triple(120, 109, Shape.Strip), Triple(560, 109, Shape.Strip), Triple(180, 56, Shape.Strip),
            Triple(119, 120, Shape.Column), Triple(179, 180, Shape.Column), Triple(110, 220, Shape.Column), Triple(179, 400, Shape.Column),
            Triple(120, 110, Shape.Card), Triple(179, 179, Shape.Card), Triple(180, 110, Shape.Card), Triple(259, 260, Shape.Card), Triple(187, 187, Shape.Card),
            Triple(260, 110, Shape.Wide), Triple(320, 260, Shape.Wide),
            Triple(180, 261, Shape.Tall), Triple(260, 261, Shape.Tall), Triple(320, 300, Shape.Tall), Triple(560, 480, Shape.Tall),
        )
        for ((w, h, shape) in cases) assertEquals("$w x $h", shape, shapeOf(w.dp, h.dp))
    }

    @Test
    fun rowsAreWholeOnly() {
        val box = FaceBox(200.dp, 200.dp)
        assertEquals(3, box.rows(36.dp, 143.dp))
        assertEquals(4, box.rows(36.dp, 144.dp))
        assertEquals(0, box.rows(36.dp, 35.dp))
        assertEquals(0, box.rows(36.dp, (-4).dp))
    }

    private val texts = listOf("Groceries", "Rs 12,50,000", "खर्च १,२५० रुपैयाँ", "Supercalifragilisticexpialidocious", "Buy milk and bread today")

    @Test
    fun fitNeverCutsAWordAtAnyScale() {
        for (scale in listOf(1f, 1.3f, 2f)) {
            val box = FaceBox(200.dp, 200.dp, scale)
            for (text in texts) {
                for (width in listOf(16, 40, 80, 120, 200, 400)) {
                    val size = box.fit(text, width.dp, Steps.figure + Steps.body, 700)
                    if (size != null) {
                        assertTrue("$text in $width at $scale", TextFit.width(text, size, 700, scale) <= width.dp)
                    } else {
                        assertTrue(TextFit.width(text, 11.sp, 700, scale) > width.dp)
                    }
                }
            }
        }
        val box = FaceBox(200.dp, 200.dp)
        assertNull(box.fit("Supercalifragilisticexpialidocious", 60.dp, Steps.body, 400))
        assertNotNull(box.fit("खर्च", 60.dp, Steps.body, 400))
    }

    @Test
    fun largeTypeStepsDown() {
        val text = "खर्च १,२५०"
        val normal = FaceBox(200.dp, 200.dp, 1f).fit(text, 150.dp, Steps.figure, 700)!!
        val large = FaceBox(200.dp, 200.dp, 2f).fit(text, 150.dp, Steps.figure, 700)
        assertTrue(large == null || large.value < normal.value)
    }

    @Test
    fun wrapBreaksBetweenWordsOnly() {
        val text = "Buy milk and bread today then call the plumber about the kitchen tap"
        val lines = TextFit.wrap(text, 90.dp, 12.sp, 400, 1f)!!
        assertTrue(lines.size > 2)
        assertEquals(text, lines.joinToString(" "))
        for (line in lines) assertTrue(line, TextFit.width(line, 12.sp, 400, 1f) <= 90.dp)
        assertNull(TextFit.wrap("Supercalifragilisticexpialidocious", 60.dp, 12.sp, 400, 1f))
        assertEquals(listOf("a", "", "b"), TextFit.wrap("a\n\nb", 90.dp, 12.sp, 400, 1f))
    }

    @Test
    fun cutEndsBetweenWordsOrLetters() {
        assertEquals("short", TextFit.cut("short", 10))
        assertEquals("one two", TextFit.cut("one two three", 9))
        assertEquals("one two", TextFit.cut("one two three", 7))
        for (text in listOf("क्षत्रिय".repeat(50), "👨‍👩‍👧".repeat(50))) {
            val letters = BreakIterator.getCharacterInstance().apply { setText(text) }
            for (max in 1..40) {
                val cut = TextFit.cut(text, max)
                assertTrue(cut.length <= max)
                assertTrue("$max", cut.isEmpty() || letters.isBoundary(cut.length))
            }
        }
    }
}
