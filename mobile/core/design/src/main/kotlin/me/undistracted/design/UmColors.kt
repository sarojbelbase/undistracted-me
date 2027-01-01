package me.undistracted.design

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import me.undistracted.model.look.inksOn
import me.undistracted.model.look.otherInk
import me.undistracted.model.shared.Shared

/** One color for each `--w-*` token, and the card, panel and dialog colors of the look. */
@Immutable
data class UmColors(
    val ink1: Color, val ink2: Color, val ink3: Color, val ink4: Color, val ink5: Color, val ink6: Color,
    val surface: Color, val surface2: Color, val surface3: Color,
    val border: Color, val divider: Color, val pageBg: Color,
    val cardBg: Color, val cardBorder: Color, val inputBorder: Color,
    val panelBg: Color, val modalBg: Color, val floatBg: Color, val scrim: Color,
    val accent: Color, val accentFg: Color,
    /** The share of black over the accent under white text. */
    val accentShade: Float,
    /** What is on or picked. In Retro off the cards it is the accent, on a card the card's ink. */
    val pick: Color, val onPick: Color,
    val danger: Color, val dangerBg: Color, val dangerBorder: Color,
    val success: Color, val successBg: Color, val successBorder: Color,
    val sunrise: Color, val sunset: Color,
    val onSolid: Color,
    /** Set in Retro only: the one ink that stands for every color with a meaning. */
    val monoInk: Color?, val onMonoInk: Color?,
) {
    /** A color that means something or belongs to somebody. In Retro it becomes the ink. */
    fun mono(meaning: Color): Color = monoInk ?: meaning

    fun onMono(meaning: Color): Color = onMonoInk ?: meaning

    /** The colors on a Retro card filled with [fill] ("#rrggbb"), as retroCardVars in the extension. */
    fun onRetro(fill: String): UmColors {
        val t = inksOn(fill)
        val card = hexColor(fill)
        val ink = hexColor(t.ink)
        val onInk = hexColor(otherInk(t.ink))
        val raised = hexColor(t.raised)
        val line = hexColor(t.line)
        val strong = hexColor(t.strong)
        val soft = hexColor(t.soft)
        return copy(
            ink1 = ink, ink2 = ink, ink3 = ink, ink4 = ink, ink5 = ink, ink6 = hexColor(t.muted),
            surface = soft, surface2 = raised, surface3 = strong,
            border = line, divider = strong,
            cardBg = card, floatBg = card, cardBorder = line, inputBorder = hexColor(t.edge), panelBg = soft,
            accent = ink, accentFg = onInk, accentShade = 0f, pick = ink, onPick = onInk,
            danger = ink, dangerBg = raised, dangerBorder = line,
            success = ink, successBg = raised, successBorder = line,
            sunrise = ink, sunset = ink, onSolid = onInk, monoInk = ink, onMonoInk = onInk,
        )
    }

    companion object {
        fun of(look: Look, dark: Boolean): UmColors {
            val clean = look.clean()
            val tokens = Shared.tokens(clean.cardStyle, dark, clean.accent, clean.palette)
            fun color(name: String): Color {
                val value = tokens.getValue(name)
                return if (value.startsWith("var(")) color(value.substring(4, value.length - 1)) else tokenColor(value)
            }
            fun optional(name: String) = if (name in tokens) color(name) else null
            val accent = color("--w-accent")
            val accentFg = color("--w-accent-fg")
            return UmColors(
                ink1 = color("--w-ink-1"), ink2 = color("--w-ink-2"), ink3 = color("--w-ink-3"),
                ink4 = color("--w-ink-4"), ink5 = color("--w-ink-5"), ink6 = color("--w-ink-6"),
                surface = color("--w-surface"), surface2 = color("--w-surface-2"), surface3 = color("--w-surface-3"),
                border = color("--w-border"), divider = color("--w-divider"), pageBg = color("--w-page-bg"),
                cardBg = color("--card-bg"), cardBorder = color("--card-border"), inputBorder = color("--input-border"),
                panelBg = color("--panel-bg"), modalBg = color("--modal-bg"), floatBg = color("--float-bg"),
                scrim = color("--modal-overlay-bg"),
                accent = accent, accentFg = accentFg, accentShade = tokens.getValue("--w-accent-shade").toFloat(),
                pick = optional("--w-pick") ?: accent, onPick = optional("--w-pick-fg") ?: accentFg,
                danger = color("--w-danger"), dangerBg = color("--w-danger-bg"), dangerBorder = color("--w-danger-border"),
                success = color("--w-success"), successBg = color("--w-success-bg"),
                successBorder = color("--w-success-border"),
                sunrise = color("--w-sunrise"), sunset = color("--w-sunset"),
                onSolid = Color.White,
                monoInk = optional("--w-mono"), onMonoInk = optional("--w-on-mono"),
            )
        }
    }
}
