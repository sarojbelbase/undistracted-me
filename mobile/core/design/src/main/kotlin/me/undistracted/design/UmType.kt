package me.undistracted.design

import android.content.Context
import android.graphics.Typeface
import android.graphics.fonts.Font as PlatformFont
import android.graphics.fonts.FontFamily as PlatformFamily
import android.os.Build
import androidx.compose.runtime.Immutable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.Typeface as ComposeTypeface
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

object UmFonts {
    /** All UI. Latin and Devanagari. CSS 800 is drawn with the 700 cut, as on the web. */
    val ui = FontFamily(
        Font(R.font.google_sans_regular, FontWeight.Normal),
        Font(R.font.google_sans_medium, FontWeight.Medium),
        Font(R.font.google_sans_semibold, FontWeight.SemiBold),
        Font(R.font.google_sans_bold, FontWeight.Bold),
    )

    /** Notes and Pocket prose: Source Serif 4, renamed because it is a cut copy. */
    val prose = FontFamily(
        Font(R.font.um_serif_regular, FontWeight.Normal),
        Font(R.font.um_serif_italic, FontWeight.Normal, FontStyle.Italic),
        Font(R.font.um_serif_bold, FontWeight.Bold),
        Font(R.font.um_serif_bold_italic, FontWeight.Bold, FontStyle.Italic),
    )

    private var headline: FontFamily? = null

    /** League Gothic for condensed headlines, Hind for Devanagari (from Android 10, else the system font). */
    fun condensed(context: Context): FontFamily = headline ?: run {
        val family = if (Build.VERSION.SDK_INT >= 29) {
            fun platform(id: Int) = PlatformFamily.Builder(PlatformFont.Builder(context.resources, id).build()).build()
            FontFamily(
                ComposeTypeface(
                    Typeface.CustomFallbackBuilder(platform(R.font.league_gothic_regular))
                        .addCustomFallback(platform(R.font.hind_semibold))
                        .setSystemFallback("sans-serif")
                        .build(),
                ),
            )
        } else {
            FontFamily(Font(R.font.league_gothic_regular))
        }
        family.also { headline = it }
    }
}

/** The type scale of the extension (1 rem is 16 sp). */
@Immutable
data class UmType(
    val display: TextStyle, val heading: TextStyle,
    val titleSoft: TextStyle, val titleBold: TextStyle,
    val subSoft: TextStyle, val subBold: TextStyle,
    val period: TextStyle, val body: TextStyle, val caption: TextStyle, val label: TextStyle,
    val muted: TextStyle, val rowTitle: TextStyle, val rowMeta: TextStyle, val micro: TextStyle,
    /** Notes and Pocket text. */
    val prose: TextStyle,
    /** Code and shortcuts. */
    val mono: TextStyle,
    // The scale of the redesign. The styles above go when no screen uses them.
    /** The day on Today, nowhere else. */
    val hero: TextStyle,
    /** The number on a sheet, and on a half sheet. */
    val figure: TextStyle, val figureSm: TextStyle,
    /** Title of a place. */
    val page: TextStyle,
    /** Name of a sheet. */
    val sheet: TextStyle,
    /** Row, button, setting. */
    val row: TextStyle,
    val read: TextStyle,
    /** The one line under something. */
    val small: TextStyle,
) {
    companion object {
        /** Numbers that change use figures of one width. */
        const val TABULAR = "tnum"

        /** [condensed] is [UmFonts.condensed], for the big numbers. */
        fun of(colors: UmColors, style: String, condensed: FontFamily = FontFamily.Default): UmType {
            val glass = style == "glass"
            val paper = style == "paper"
            fun text(
                size: TextUnit,
                weight: FontWeight,
                line: Double,
                color: androidx.compose.ui.graphics.Color,
                tracking: TextUnit = 0.sp,
                // On glass nothing is below 500.
            ) = TextStyle(
                fontFamily = UmFonts.ui,
                fontSize = size,
                fontWeight = if (glass && weight.weight < 500) FontWeight.Medium else weight,
                lineHeight = line.em,
                letterSpacing = tracking,
                color = color,
            )
            val semi = FontWeight.SemiBold
            val bold = FontWeight.Bold
            val plain = if (paper) FontWeight.Medium else FontWeight.Normal
            fun number(size: TextUnit) = text(size, FontWeight.Normal, 1.0, colors.ink1)
                .copy(fontFamily = condensed, fontWeight = FontWeight.Normal, fontFeatureSettings = TABULAR)
            return UmType(
                // The size of a big figure is the widget's own.
                display = text(TextUnit.Unspecified, bold, 1.0, colors.ink2, (-0.025).em),
                heading = text(18.sp, if (glass) bold else semi, 1.5, if (paper) colors.ink2 else colors.ink1),
                titleSoft = text(16.sp, semi, 1.5, colors.ink5),
                titleBold = text(16.sp, bold, 1.5, colors.accent),
                subSoft = text(14.sp, semi, 1.4, colors.ink5),
                subBold = text(14.sp, bold, 1.4, colors.accent),
                period = text(20.sp, semi, 1.4, colors.ink5),
                body = text(14.sp, plain, 1.4, colors.ink1),
                caption = text(12.sp, FontWeight.Normal, 1.35, colors.ink4),
                label = text(12.sp, if (glass) bold else semi, 1.35, if (paper) colors.ink3 else colors.ink4),
                muted = text(12.sp, plain, 1.4, if (paper) colors.ink5 else colors.ink3).copy(textAlign = TextAlign.Center),
                rowTitle = text(12.sp, semi, 1.35, colors.ink1),
                rowMeta = text(11.sp, FontWeight.Medium, 1.3, colors.ink4),
                micro = text(10.sp, bold, 1.2, androidx.compose.ui.graphics.Color.Unspecified, 0.01.em),
                prose = text(14.sp, FontWeight.Normal, 1.75, colors.ink1).copy(fontFamily = UmFonts.prose, fontWeight = FontWeight.Normal),
                mono = text(12.sp, FontWeight.Normal, 1.4, colors.ink1).copy(fontFamily = FontFamily.Monospace),
                hero = number(136.sp),
                figure = number(52.sp),
                figureSm = number(34.sp),
                page = text(32.sp, bold, 1.2, colors.ink1),
                sheet = text(19.sp, bold, 1.3, colors.ink1),
                row = text(17.sp, semi, 1.3, colors.ink1),
                read = text(16.sp, FontWeight.Medium, 1.4, colors.ink1),
                small = text(13.sp, FontWeight.Medium, 1.35, colors.ink3),
            )
        }
    }
}
