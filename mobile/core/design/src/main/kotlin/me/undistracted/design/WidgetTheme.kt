package me.undistracted.design

import androidx.compose.ui.graphics.Color
import androidx.glance.color.ColorProvider
import androidx.glance.unit.ColorProvider
import me.undistracted.model.look.retroFill

/** The colors a widget face asks for. */
enum class Token(internal val of: (UmColors) -> Color) {
    CardBg({ it.cardBg }), CardBorder({ it.cardBorder }), PageBg({ it.pageBg }),
    Ink1({ it.ink1 }), Ink2({ it.ink2 }), Ink3({ it.ink3 }), Ink4({ it.ink4 }), Ink5({ it.ink5 }), Ink6({ it.ink6 }),
    Surface({ it.surface }), Surface2({ it.surface2 }), Surface3({ it.surface3 }),
    Border({ it.border }), Divider({ it.divider }), InputBorder({ it.inputBorder }), PanelBg({ it.panelBg }),
    Accent({ it.accent }), AccentFg({ it.accentFg }), Pick({ it.pick }), OnPick({ it.onPick }),
    Danger({ it.danger }), DangerBg({ it.dangerBg }), Success({ it.success }), SuccessBg({ it.successBg }),
    Sunrise({ it.sunrise }), Sunset({ it.sunset }), OnSolid({ it.onSolid }),
}

/**
 * The look of one widget as Glance takes it: day and night pairs.
 *
 * Mode "light" or "dark" is fixed, anything else follows the phone. A widget on
 * "auto" resolves it first (computeAutoMode) and passes the answer in the look.
 *
 * [retroColor] is the color picked in the widget's menu and [name] tells several
 * widgets of one type apart (a bookmark's address). Both count in Retro only.
 */
class WidgetTheme(look: Look, type: String, retroColor: String? = null, name: String? = null) {
    private val look = look.clean()
    private val style = this.look.cardStyle
    private val dayDark = this.look.mode == "dark"
    private val nightDark = this.look.mode != "light"
    private val fill = if (style == "retro") retroFill(type, retroColor, name) else null

    /** The colors in the day and at night. */
    val day: UmColors = colors(dayDark)
    val night: UmColors = colors(nightDark)

    private fun colors(dark: Boolean): UmColors {
        val base = UmColors.of(look, dark)
        return if (fill != null) base.onRetro(fill) else base
    }

    private fun byMode(light: Int, dark: Int, follow: Int) = when {
        dayDark -> dark
        !nightDark -> light
        else -> follow
    }

    /** The background drawable of the card. */
    val card: Int = when (style) {
        "retro" -> R.drawable.card_flat_retro
        "solid" -> R.drawable.card_flat_solid
        "glass" -> byMode(R.drawable.card_glass_light, R.drawable.card_glass_dark, R.drawable.card_glass)
        else -> byMode(R.drawable.card_paper_light, R.drawable.card_paper_dark, R.drawable.card_paper)
    }

    /** What to tint [card] with. Null for paper and glass, which carry their own colors. */
    val tint: ColorProvider? = if (style == "retro" || style == "solid") color(Token.CardBg) else null

    /** A drawable that lies over the card at its size: the pen line of paper, the 1 dp line of Solid. */
    val edge: Int? = when (style) {
        "paper" -> byMode(R.drawable.card_pen_light, R.drawable.card_pen_dark, R.drawable.card_pen)
        "solid" -> R.drawable.card_edge_solid
        else -> null
    }

    /** What to tint [edge] with, Solid only. */
    val edgeTint: ColorProvider? = if (style == "solid") color(Token.CardBorder) else null

    fun color(token: Token): ColorProvider = ColorProvider(day = token.of(day), night = token.of(night))

    /** A color that means something. In Retro it becomes the card's ink. */
    fun mono(dayColor: Color, nightColor: Color = dayColor): ColorProvider =
        ColorProvider(day = day.mono(dayColor), night = night.mono(nightColor))
}
