package me.undistracted.widgets.countdown

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.size
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.TextFit

// The small parts that the faces of Countdown and Special days share.

internal val TARGET = 48.dp
internal val SMALL = listOf(12, 11, 10).map { it.sp }

internal class Fitted(val text: String, val size: TextUnit, val lines: Int = 1)

/** The height of one line of [text]: some scripts stand taller. */
internal fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0590..0x1FFF }) line(size) * 1.25f else line(size)

internal fun FaceBox.height(part: Fitted?): Dp = part?.let { tall(it.text, it.size) * it.lines } ?: 0.dp

internal fun FaceBox.wide(text: String, size: TextUnit, weight: Int = 700) = TextFit.width(text, size, weight, fontScale)

/** [text] whole on one line at the largest size it fits. */
internal fun FaceBox.words(text: String, width: Dp, height: Dp, sizes: List<TextUnit> = SMALL, weight: Int = 700): Fitted? =
    if (text.isEmpty()) null
    else sizes.firstOrNull { tall(text, it) <= height && wide(text, it, weight) <= width }?.let { Fitted(text, it) }

/** [text] whole, or its start with "…". */
internal fun FaceBox.shortened(text: String, width: Dp, height: Dp, size: TextUnit, weight: Int = 700): Fitted? {
    val one = text.replace('\n', ' ')
    if (one.isEmpty() || tall(one, size) > height) return null
    if (wide(one, size, weight) <= width) return Fitted(one, size)
    var max = one.length - 1
    while (max > 0) {
        val cut = TextFit.cut(one, max)
        if (cut.isEmpty()) break
        if (wide("$cut…", size, weight) <= width) return Fitted("$cut…", size)
        max = cut.length - 1
    }
    return null
}

/** Up to [lines] lines of [text] at the largest of [sizes], else one line cut short. */
internal fun FaceBox.title(text: String, width: Dp, height: Dp, sizes: List<TextUnit>, lines: Int = 2): Fitted? =
    sizes.firstNotNullOfOrNull { size ->
        wrap(text, width, size, 700)?.size?.takeIf { it <= lines && tall(text, size) * it <= height }
            ?.let { Fitted(text, size, it) }
    } ?: shortened(text, width, height, sizes.last())

internal fun GlanceModifier.target(action: Action?, name: String): GlanceModifier =
    (if (action != null) clickable(action) else this).semantics { contentDescription = name }

@Composable
internal fun Icon(theme: WidgetTheme, icon: Int, size: Dp, color: Token) = Image(
    ImageProvider(icon),
    contentDescription = null,
    modifier = GlanceModifier.size(size),
    colorFilter = ColorFilter.tint(theme.color(color)),
)

@Composable
internal fun Line(
    part: Fitted,
    color: ColorProvider,
    weight: FontWeight = FontWeight.Bold,
    align: TextAlign = TextAlign.Start,
) = Text(
    part.text,
    style = TextStyle(color = color, fontSize = part.size, fontWeight = weight, textAlign = align),
    maxLines = part.lines,
)

/** A target of [size] with the add button drawn inside it. */
@Composable
internal fun Add(theme: WidgetTheme, action: Action?, size: Dp, name: Int) {
    val words = LocalContext.current.getString(name)
    Box(GlanceModifier.size(size).target(action, words), contentAlignment = Alignment.Center) {
        val face = min(size, 36.dp)
        Box(
            GlanceModifier.size(face)
                .background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.color(Token.Accent)))
                .cornerRadius(8.dp),
            contentAlignment = Alignment.Center,
        ) {
            Icon(theme, UmIcons.PlusLg, face / 2, Token.AccentFg)
        }
    }
}
