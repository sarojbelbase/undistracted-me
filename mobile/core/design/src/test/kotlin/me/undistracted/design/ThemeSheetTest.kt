package me.undistracted.design

import android.content.Context
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class ThemeSheetTest {
    private val styles = listOf("paper", "glass", "retro", "solid")

    @Composable
    private fun Text(text: String, style: TextStyle) = BasicText(text, style = style)

    @Composable
    private fun Card(style: String, dark: Boolean, width: Int, height: Int) {
        UmTheme(Look(style, "light", "Cocoa", "nord"), dark) {
            Box(Modifier.background(UmTheme.colors.pageBg).padding(12.dp)) {
                val page = UmTheme.colors
                val colors = if (style == "retro") page.onRetro("#b8caa5") else page
                val surface = if (style == "retro") {
                    Modifier.background(colors.cardBg, UmTheme.card.shape)
                } else {
                    Modifier.umCard("expense")
                }
                val type = UmType.of(colors, style)
                Column(Modifier.size(width.dp, height.dp).then(surface).padding(16.dp)) {
                    Text("Expenses", type.subSoft.copy(color = colors.ink1))
                    Box(Modifier.padding(vertical = 8.dp).width(width.dp).height(1.dp).background(colors.divider))
                    Text("$ 1,250", type.display.copy(fontSize = 32.sp))
                    Text("This week spending", type.body.copy(color = colors.ink3))
                    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Budget", type.titleBold.copy(fontSize = 12.sp))
                        Text("Left $ 400", type.caption)
                    }
                }
            }
        }
    }

    @Test
    fun cards() = Shots.sheet(
        "theme-cards",
        styles.flatMap { style ->
            listOf(false, true).map { dark ->
                "$style ${if (dark) "dark" else "light"}" to @Composable { Card(style, dark, 200, 168) }
            }
        },
    )

    @Test
    fun paperSizes() = Shots.sheet(
        "theme-paper-sizes",
        listOf(false, true).flatMap { dark ->
            listOf(110 to 110, 320 to 143, 180 to 56).map { (w, h) ->
                "$w x $h" to @Composable {
                    UmTheme(Look("paper", "light", "Cocoa", "nord"), dark) {
                        Box(Modifier.background(UmTheme.colors.pageBg).padding(12.dp)) {
                            Box(Modifier.size(w.dp, h.dp).umCard("clock"))
                        }
                    }
                }
            }
        },
    )

    /** The drawables of the home screen, as a launcher shows them: background of a plain view. */
    @Test
    fun widgetCards() {
        val sizes = listOf(110 to 110, 320 to 143, 180 to 56, 48 to 48, 320 to 300)
        Shots.views(
            "theme-widget-cards",
            styles.flatMap { style ->
                listOf("light", "dark").flatMap { mode ->
                    val theme = WidgetTheme(Look(style, mode, "Cocoa", "nord"), "expense")
                    val colors = theme.day
                    (if (style == "paper") sizes else sizes.take(1)).map { (w, h) ->
                        "$style $mode $w x $h" to { context: Context ->
                            val density = context.resources.displayMetrics.density
                            View(context).apply {
                                layoutParams = android.view.ViewGroup.LayoutParams((w * density).toInt(), (h * density).toInt())
                                background = context.getDrawable(theme.card)!!.mutate()
                                if (theme.tint != null) {
                                    background.setTint(colors.cardBg.toArgb())
                                }
                                theme.edge?.let { edge ->
                                    foreground = context.getDrawable(edge)!!.mutate().apply {
                                        if (theme.edgeTint != null) setTint(colors.cardBorder.toArgb())
                                    }
                                }
                            }
                        }
                    }
                }
            },
        )
    }

    @Composable
    private fun Scale(dark: Boolean, sample: String, figures: String) {
        UmTheme(Look("paper", "light", "Cocoa", "nord"), dark) {
            val t = UmTheme.type
            val condensed = t.heading.copy(fontFamily = UmFonts.condensed(LocalContext.current), fontSize = 28.sp)
            Column(Modifier.background(UmTheme.colors.pageBg).padding(12.dp).width(380.dp)) {
                listOf(
                    "display" to t.display.copy(fontSize = 40.sp), "heading" to t.heading, "titleSoft" to t.titleSoft,
                    "titleBold" to t.titleBold, "subSoft" to t.subSoft, "subBold" to t.subBold, "period" to t.period,
                    "body" to t.body, "caption" to t.caption, "label" to t.label, "muted" to t.muted,
                    "rowTitle" to t.rowTitle, "rowMeta" to t.rowMeta, "micro" to t.micro.copy(color = UmTheme.colors.ink1),
                    "prose" to t.prose, "mono" to t.mono, "condensed" to condensed,
                ).forEach { (name, style) ->
                    Text("$name $sample $figures", style)
                }
            }
        }
    }

    @Test
    fun typeLatin() = Shots.sheet(
        "theme-type-latin",
        listOf("light" to @Composable { Scale(false, "Expenses", "$1,250") }),
    )

    @Test
    fun typeDevanagari() = Shots.sheet(
        "theme-type-devanagari",
        listOf("dark" to @Composable { Scale(true, "खर्च", "१,२५० रु") }),
    )
}
