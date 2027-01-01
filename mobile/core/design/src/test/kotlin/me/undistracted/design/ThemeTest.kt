package me.undistracted.design

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.toArgb
import androidx.core.content.res.ResourcesCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.testing.testContext
import me.undistracted.model.look.contrast
import me.undistracted.model.look.luminance
import me.undistracted.model.look.retroFill
import me.undistracted.model.shared.Shared
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class ThemeTest {
    private val paper = Look("paper", "light", "Cocoa", "nord")
    private val styles = listOf("paper", "glass", "retro", "solid")

    @Test
    fun paperLightColorsAreThoseOfTheExtension() {
        val c = UmColors.of(paper, dark = false)
        assertEquals(Color(0xFF111111), c.ink1)
        assertEquals(Color(0xFFFBF8F1), c.cardBg)
        assertEquals(Color(0xFF715344), c.accent)
        assertEquals(c.accent, c.pick)
        assertNull(c.monoInk)
        assertEquals(Color.Red, c.mono(Color.Red))
    }

    @Test
    fun inRetroAMeaningBecomesTheInk() {
        val look = paper.copy(cardStyle = "retro")
        val page = UmColors.of(look, dark = false)
        assertEquals(page.ink1, page.mono(Color.Red))
        assertEquals(Color(0xFF715344), page.pick)
        val card = page.onRetro("#efd353")
        assertEquals(Color(0xFFEFD353), card.cardBg)
        assertEquals(Color(0xFF141312), card.ink1)
        assertEquals(card.ink1, card.pick)
        assertEquals(card.ink1, card.mono(Color.Red))
    }

    @Test
    fun anOldOrUnknownLookStillPaints() {
        val old = Look("comic", "light", "Nobody", "gone").clean()
        assertEquals(Look("retro", "light", "Matte Black", "nord"), old)
        assertEquals(Look("paper", "light", "Cocoa", "nord"), Look.of(null))
    }

    @Test
    fun everyLookHasColorsAndAShape() {
        for (style in styles) for (dark in listOf(false, true)) for (a in Shared.accents) for (p in Shared.palettes) {
            val look = Look(style, "light", a.name, p.id)
            UmColors.of(look, dark)
            UmCardShape.of(look, dark)
        }
    }

    @Test
    fun cardShapesAreReadFromTheTokens() {
        val sheet = UmCardShape.of(paper, dark = false)
        assertEquals(3, sheet.shadows.size)
        assertEquals(-10f, sheet.shadows[2].spread)
        assertEquals(135f, sheet.gradient!!.angle)
        assertEquals(listOf(0f, 0.42f, 1f), sheet.gradient.stops)
        // The two inset shadows of glass are left out.
        assertEquals(2, UmCardShape.of(paper.copy(cardStyle = "glass"), dark = false).shadows.size)
        assertTrue(UmCardShape.of(paper.copy(cardStyle = "retro"), dark = false).shadows.isEmpty())
    }

    @Test
    fun aWidgetOnAFixedModeDoesNotFollowThePhone() {
        val light = WidgetTheme(paper, "expense")
        assertEquals(light.day, light.night)
        assertEquals(R.drawable.card_paper_light, light.card)
        assertNull(light.tint)

        val dark = WidgetTheme(paper.copy(mode = "dark"), "expense")
        assertEquals(dark.day, dark.night)
        assertEquals(R.drawable.card_paper_dark, dark.card)

        val follows = WidgetTheme(paper.copy(mode = "auto"), "expense")
        assertNotEquals(follows.day.ink1, follows.night.ink1)
        assertEquals(R.drawable.card_paper, follows.card)
    }

    @Test
    fun aRetroWidgetTakesItsColorByTypeOrByChoice() {
        val look = paper.copy(cardStyle = "retro")
        assertEquals(Color(0xFFB8CAA5), WidgetTheme(look, "expense").day.cardBg)
        assertEquals(Color(0xFF141312), WidgetTheme(look, "expense", retroColor = "black").day.cardBg)
        assertNotNull(WidgetTheme(look, "expense").tint)
        assertNotNull(WidgetTheme(paper, "expense").edge)
        assertNull(WidgetTheme(paper.copy(cardStyle = "solid"), "expense").edge)
        assertNull(WidgetTheme(look, "expense").edge)
    }

    @Test
    fun everyCardDrawableInflates() {
        val context = testContext()
        for (style in styles) for (mode in listOf("light", "dark", "auto")) {
            assertNotNull(context.getDrawable(WidgetTheme(paper.copy(cardStyle = style, mode = mode), "clock").card))
        }
    }

    @Test
    fun thePenLineOfAWidgetIsScaledToTheScreen() {
        val context = testContext()
        val pen = context.getDrawable(WidgetTheme(paper, "clock").edge!!)!!
        // Two corners of 43 dp and the straight pixel between, whatever the density of the file.
        assertEquals((87 * context.resources.displayMetrics.density).toInt(), pen.intrinsicWidth)
    }

    @Test
    fun theFontsCarryDevanagari() {
        val context = testContext()
        for (id in listOf(R.font.google_sans_regular, R.font.google_sans_bold, R.font.hind_semibold)) {
            val paint = Paint().apply { typeface = ResourcesCompat.getFont(context, id) }
            assertTrue(paint.hasGlyph("क"))
            assertTrue(paint.hasGlyph("१"))
        }
        // A number in the UI font is drawn, so the font file is not broken.
        val bitmap = Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888)
        val paint = Paint().apply {
            typeface = ResourcesCompat.getFont(context, R.font.um_serif_regular)
            textSize = 30f
            color = Color.Black.toArgb()
        }
        Canvas(bitmap).drawText("Ag", 0f, 30f, paint)
        assertFalse(bitmap.sameAs(Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888)))
    }

    // ─── Contrast ────────────────────────────────────────────────────────────

    private fun ratio(a: Color, b: Color): Double {
        fun light(c: Color) = luminance(c.red * 255.0, c.green * 255.0, c.blue * 255.0)
        return contrast(light(a), light(b))
    }

    /** Text tokens that do not reach 4.5 to 1 on the card, as "style mode token on-what". */
    private fun failures(): Set<String> {
        val found = sortedSetOf<String>()
        for (style in styles) for (dark in listOf(false, true)) for (a in Shared.accents) for (p in Shared.palettes) {
            val page = UmColors.of(Look(style, "light", a.name, p.id), dark)
            val mode = if (dark) "dark" else "light"
            val cards = if (style == "retro") {
                Shared.retro.tiles.map { it.id to page.onRetro(retroFill("clock", it.id)) }
            } else {
                listOf((if (style == "solid") p.id else "card") to page)
            }
            for ((on, c) in cards) {
                // A see-through card is judged over the page.
                val ground = c.cardBg.compositeOver(c.pageBg)
                val texts = listOf(
                    "ink1" to c.ink1, "ink2" to c.ink2, "ink3" to c.ink3, "ink4" to c.ink4,
                    "ink5" to c.ink5, "ink6" to c.ink6, "accent" to c.accent,
                )
                for ((token, color) in texts) {
                    if (ratio(color.compositeOver(ground), ground) >= 4.5) continue
                    val what = if (token == "accent" && style != "solid" && style != "retro") "${a.name}" else on
                    found += "$style $mode $token $what"
                }
            }
        }
        return found
    }

    @Test
    fun textOnACardReadsAsWellAsInTheExtension() {
        // The values are the extension's own. These pairs are below 4.5 there too, and
        // are listed so that a new one fails here. Do not change a token to shorten it.
        assertEquals(KNOWN_BELOW_AA.sorted(), failures().toList())
    }

    private companion object {
        val KNOWN_BELOW_AA = listOf(
            "glass light ink6 card",
            "paper light ink6 card",
            "solid dark accent solarized",
            "solid dark ink5 everforest",
            "solid dark ink5 nord",
            "solid dark ink5 tokyo-night",
            "solid dark ink6 everforest",
            "solid dark ink6 nord",
            "solid dark ink6 tokyo-night",
            "solid light ink5 catppuccin",
            "solid light ink5 everforest",
            "solid light ink5 rose-pine",
            "solid light ink6 catppuccin",
            "solid light ink6 everforest",
            "solid light ink6 rose-pine",
        )
    }
}
