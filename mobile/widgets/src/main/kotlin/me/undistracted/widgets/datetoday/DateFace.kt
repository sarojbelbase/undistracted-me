package me.undistracted.widgets.datetoday

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import me.undistracted.design.Token
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalAppWidgetId
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the day number, the weekday, the month, the year.

private val NUMBER = listOf(200, 160, 132, 112, 96, 80, 68, 60, 54, 48, 40, 32, 28, 24, 22, 20, 18, 16, 14).map { it.sp }
private val NAMES = listOf(16, 14, 13, 12, 11, 10).map { it.sp }
private val LARGE_NAMES = listOf(24, 20, 18, 16, 14, 13, 12, 11, 10).map { it.sp }

private fun FaceBox.number(text: String, width: Dp, height: Dp, max: Float = 200f): TextUnit? =
    NUMBER.firstOrNull { it.value <= max && line(it) <= height && TextFit.width(text, it, 700, fontScale) <= width }

/** The largest of [sizes] at which [text] is whole on one line of [height] at most. */
private fun FaceBox.name(text: String, width: Dp, height: Dp, sizes: List<TextUnit>): TextUnit? =
    sizes.firstOrNull { line(it) <= height && TextFit.width(text, it, 700, fontScale) <= width }

@Composable
internal fun DateFace(data: DateData, box: FaceBox, theme: WidgetTheme) {
    val description = "${data.weekday}, ${data.month} ${data.day}, ${data.year}"
    val context = LocalContext.current
    val id = LocalAppWidgetId.current
    val said = if (id == null) description else "$description. ${context.getString(R.string.w_opens_settings)}"
    WidgetCard(theme, box, id?.let { WidgetActions.configure(context, it) }, said, alignment = Alignment.Center) {
        when (box.shape) {
            Shape.Strip, Shape.Wide -> Strip(data, box, theme)
            else -> Down(data, box, theme)
        }
    }
}

@Composable
private fun Down(data: DateData, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val tile = box.shape == Shape.Tile
    val sizes = if (box.shape == Shape.Tall) LARGE_NAMES else NAMES
    // The number keeps at least this much before a word gets a line.
    val least = if (height < 60.dp) box.line(18.sp) else maxOf(box.line(28.sp), height * 0.45f)
    var free = height - least

    val weekday = box.name(data.weekday, width, free, sizes)
    weekday?.let { free -= box.line(it) }
    val month = box.name(data.month, width, free, sizes)
    month?.let { free -= box.line(it) }
    // Beside the weekday when the card is wide enough, as the extension does.
    val row = !tile && weekday != null && month != null &&
        TextFit.width("${data.weekday}  ${data.month}", weekday, 700, box.fontScale) <= width
    if (row) free += box.line(requireNotNull(month))
    // The year never makes the number small.
    val year = if (tile) null else box.name(data.year, width, free, sizes.filter { it <= 16.sp })
        ?.takeIf { free - box.line(it) + least >= box.line(54.sp) }
    year?.let { free -= box.line(it) }

    val max = if (tile) 54f else 200f
    val day = box.number(data.day, width, free + least, max)
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (!tile && row) {
            Row {
                Word(data.weekday, requireNotNull(weekday), theme.color(Token.Ink3))
                Spacer(GlanceModifier.width(6.dp))
                Word(data.month, requireNotNull(weekday), theme.color(Token.Accent))
            }
        } else if (!tile) {
            weekday?.let { Word(data.weekday, it, theme.color(Token.Ink3)) }
            month?.let { Word(data.month, it, theme.color(Token.Accent)) }
        }
        day?.let { Word(data.day, it, theme.color(Token.Ink1)) }
        if (tile) {
            weekday?.let { Word(data.weekday, it, theme.color(Token.Ink3)) }
            month?.let { Word(data.month, it, theme.color(Token.Ink4), FontWeight.Medium) }
        }
        year?.let { Word(data.year, it, theme.color(Token.Ink4), FontWeight.Medium) }
    }
}

// Low or wide: the number on the left, the weekday over "Month Year" on the right.
@Composable
private fun Strip(data: DateData, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val sizes = if (box.shape == Shape.Wide) LARGE_NAMES else NAMES
    val day = box.number(data.day, width * 0.4f, height)
    val taken = day?.let { TextFit.width(data.day, it, 700, box.fontScale) + 14.dp } ?: 0.dp
    val beside = width - taken
    val weekday = box.name(data.weekday, beside, height, sizes)
    val both = "${data.month} ${data.year}"
    val rest = weekday?.let { box.name(both, beside, height - box.line(it), sizes.filter { s -> s <= it }) }
    val short = weekday?.let { if (rest == null) box.name(data.month, beside, height - box.line(it), sizes) else null }
    Row(verticalAlignment = Alignment.CenterVertically) {
        day?.let {
            Word(data.day, it, theme.color(Token.Ink1))
            Spacer(GlanceModifier.width(14.dp))
        }
        Column {
            weekday?.let { Word(data.weekday, it, theme.color(Token.Ink2)) }
            rest?.let { Word(both, it, theme.color(Token.Ink4), FontWeight.Medium) }
            short?.let { Word(data.month, it, theme.color(Token.Ink4), FontWeight.Medium) }
        }
    }
}

@Composable
private fun Word(text: String, size: TextUnit, color: ColorProvider, weight: FontWeight = FontWeight.Bold) = Text(
    text,
    style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = TextAlign.Center),
    maxLines = 1,
)
