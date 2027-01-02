package me.undistracted.design

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import me.undistracted.model.shared.Shared

/** The shape of a card in this look. */
@Immutable
class UmCardShape internal constructor(
    val shape: RoundedCornerShape,
    val borderWidth: Dp,
    internal val shadows: List<CssShadow>,
    internal val gradient: CssGradient?,
) {
    companion object {
        internal fun of(look: Look, dark: Boolean): UmCardShape {
            val tokens = Shared.tokens(look.cardStyle, dark, look.accent, look.palette)
            val (tl, tr, br, bl) = cssCorners(tokens.getValue("--card-radius"))
            return UmCardShape(
                shape = RoundedCornerShape(tl.dp, tr.dp, br.dp, bl.dp),
                borderWidth = cssCorners(tokens.getValue("--card-border-width")).first().dp,
                shadows = cssShadows(tokens.getValue("--card-shadow")),
                gradient = cssGradient(tokens.getValue("--card-texture")),
            )
        }
    }
}

private val LocalColors = staticCompositionLocalOf<UmColors> { error("no UmTheme") }
private val LocalType = staticCompositionLocalOf<UmType> { error("no UmTheme") }
private val LocalLook = staticCompositionLocalOf<Look> { error("no UmTheme") }
private val LocalDark = staticCompositionLocalOf { false }
private val LocalCard = staticCompositionLocalOf<UmCardShape> { error("no UmTheme") }

object UmTheme {
    val colors: UmColors @Composable @ReadOnlyComposable get() = LocalColors.current
    val type: UmType @Composable @ReadOnlyComposable get() = LocalType.current
    val look: Look @Composable @ReadOnlyComposable get() = LocalLook.current
    val dark: Boolean @Composable @ReadOnlyComposable get() = LocalDark.current
    val card: UmCardShape @Composable @ReadOnlyComposable get() = LocalCard.current
}

/**
 * In Retro, [content] with the colors of a block filled with [fill]. In the other looks, and
 * without a fill, nothing changes.
 */
@Composable
fun UmTinted(fill: Color?, content: @Composable () -> Unit) {
    val look = UmTheme.look
    if (fill == null || look.cardStyle != "retro") {
        content()
        return
    }
    val base = UmTheme.colors
    val context = LocalContext.current
    val colors = remember(base, fill) { base.onRetro("#%06x".format(fill.toArgb() and 0xffffff)) }
    val type = remember(colors) { UmType.of(colors, look.cardStyle, UmFonts.condensed(context)) }
    CompositionLocalProvider(LocalColors provides colors, LocalType provides type, content = content)
}

/** [dark] is the mode in use: the caller has resolved "auto". */
@Composable
fun UmTheme(look: Look, dark: Boolean, content: @Composable () -> Unit) {
    val clean = remember(look) { look.clean() }
    val colors = remember(clean, dark) { UmColors.of(clean, dark) }
    val context = LocalContext.current
    val type = remember(clean, colors) { UmType.of(colors, clean.cardStyle, UmFonts.condensed(context)) }
    val card = remember(clean, dark) { UmCardShape.of(clean, dark) }

    // So that Material parts follow the look.
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val surface = colors.cardBg.compositeOver(colors.pageBg)
    val scheme = base.copy(
        primary = colors.accent, onPrimary = colors.accentFg,
        secondary = colors.accent, onSecondary = colors.accentFg,
        background = colors.pageBg, onBackground = colors.ink1,
        surface = surface, onSurface = colors.ink1,
        surfaceVariant = colors.surface2, onSurfaceVariant = colors.ink4,
        surfaceContainerLowest = surface, surfaceContainerLow = surface, surfaceContainer = colors.panelBg,
        surfaceContainerHigh = colors.modalBg, surfaceContainerHighest = colors.modalBg,
        outline = colors.inputBorder, outlineVariant = colors.divider,
        error = colors.danger, scrim = colors.scrim,
    )
    val material = Typography(
        headlineSmall = type.heading, titleMedium = type.titleSoft, titleSmall = type.subSoft,
        bodyLarge = type.body, bodyMedium = type.body, bodySmall = type.caption,
        labelLarge = type.subSoft, labelMedium = type.label, labelSmall = type.micro,
    )
    CompositionLocalProvider(
        LocalColors provides colors, LocalType provides type, LocalLook provides clean,
        LocalDark provides dark, LocalCard provides card,
    ) {
        MaterialTheme(colorScheme = scheme, typography = material, content = content)
    }
}
