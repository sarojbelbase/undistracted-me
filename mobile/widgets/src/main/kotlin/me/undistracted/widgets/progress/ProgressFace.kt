package me.undistracted.widgets.progress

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
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.size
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

// Parts by rank: the percent, what it is a share of, the dots, the date.

private val FIGURE = listOf(80, 68, 54, 48, 40, 32, 28, 24, 22, 20, 18, 16, 14, 12, 10, 8, 7).map { it.sp }
private val WORDS = listOf(16, 14, 13, 12, 11, 10).map { it.sp }

private fun FaceBox.size(text: String, width: Dp, height: Dp, sizes: List<TextUnit>): TextUnit? =
    sizes.firstOrNull { line(it) <= height && TextFit.width(text, it, 700, fontScale) <= width }

private fun share(label: String) = when (label) {
    "Week" -> R.string.w_progress_of_week
    "Month" -> R.string.w_progress_of_month
    "Year" -> R.string.w_progress_of_year
    else -> R.string.w_progress_of_day
}

@Composable
internal fun ProgressFace(data: ProgressData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val percent = "${data.percentage}%"
    val of = context.getString(share(data.label))
    val description = listOfNotNull("$percent $of", data.subtitle).joinToString(", ")
    val id = LocalAppWidgetId.current
    val said = if (id == null) description else "$description. ${context.getString(R.string.w_opens_settings)}"
    WidgetCard(theme, box, id?.let { WidgetActions.configure(context, it) }, said, alignment = Alignment.Center) {
        when (box.shape) {
            Shape.Tile -> Tile(percent, of, box, theme)
            Shape.Strip -> Strip(data, percent, of, box, theme)
            else -> Dots(data, percent, box, theme)
        }
    }
}

@Composable
private fun Tile(percent: String, of: String, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val words = box.size(of, width, box.innerHeight - box.line(18.sp), WORDS.filter { it <= 14.sp })
    val figure = box.size(percent, width, box.innerHeight - (words?.let { box.line(it) } ?: 0.dp), FIGURE)
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        figure?.let { Word(percent, it, theme.color(Token.Ink1)) }
        words?.let { Word(of, it, theme.color(Token.Ink4), FontWeight.Medium) }
    }
}

@Composable
private fun Strip(data: ProgressData, percent: String, of: String, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val figure = box.size(percent, width * 0.5f, height, FIGURE)
    val beside = width - (figure?.let { TextFit.width(percent, it, 700, box.fontScale) + 12.dp } ?: 0.dp)
    val words = box.size(of, beside, height, WORDS)
    val date = words?.let { first ->
        data.subtitle?.let { box.size(it, beside, height - box.line(first), WORDS.filter { s -> s <= first }) }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        figure?.let {
            Word(percent, it, theme.color(Token.Ink1))
            Spacer(GlanceModifier.width(12.dp))
        }
        Column {
            words?.let { Word(of, it, theme.color(Token.Ink2)) }
            date?.let { Word(data.subtitle.orEmpty(), it, theme.color(Token.Ink4), FontWeight.Medium) }
        }
    }
}

@Composable
private fun Dots(data: ProgressData, percent: String, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val large = box.shape == Shape.Tall
    val title = LocalContext.current.getString(R.string.w_progress_title, data.label)
    // Room for the dots: four rows of 12 dp.
    val least = 48.dp

    val figures = FIGURE.filter { it <= if (large) 48.sp else 24.sp }
    val titles = if (large) listOf(20, 18, 16, 14, 13, 12, 11, 10).map { it.sp } else WORDS
    val figure = box.size(percent, width, height - least, figures)
    var free = height - (figure?.let { box.line(it) } ?: 0.dp)
    val taken = figure?.let { TextFit.width(percent, it, 700, box.fontScale) } ?: 0.dp
    val beside = titles.firstOrNull { TextFit.width(title, it, 700, box.fontScale) + taken + 12.dp <= width && box.line(it) <= height - least }
    // A title too wide for the card gives way to the shorter words.
    val of = LocalContext.current.getString(share(data.label))
    val long = if (beside != null) null else box.size(title, width, free - least, titles)
    val heading = if (beside != null || long != null) title else of
    val above = if (beside != null) null else long ?: box.size(of, width, free - least, titles)
    above?.let { free -= box.line(it) }
    val date = data.subtitle?.let { box.size(it, width, free - least - 8.dp, titles.filter { s -> s <= 16.sp }) }
    date?.let { free -= box.line(it) }
    val gridHeight = min(free - 4.dp, width * 0.75f)

    // The layout whose cells are largest. A row holds 10 views at most.
    val (columns, rows) = listOf(6 to 4, 8 to 3, 4 to 6).maxBy { (c, r) -> min(width / c, gridHeight / r).value }
    val dot = min(min(width / columns, gridHeight / rows) * 0.55f, 28.dp)

    Column(GlanceModifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (beside != null) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Box(GlanceModifier.defaultWeight()) { Word(title, beside, theme.color(Token.Ink3)) }
                figure?.let { Word(percent, it, theme.color(Token.Accent)) }
            }
        } else {
            above?.let { Word(heading, it, theme.color(Token.Ink3)) }
            figure?.let { Word(percent, it, theme.color(Token.Accent)) }
        }
        if (dot >= 4.dp) {
            Spacer(GlanceModifier.height(4.dp))
            Column(GlanceModifier.fillMaxWidth().height(gridHeight)) {
                for (r in 0 until rows) {
                    Row(GlanceModifier.fillMaxWidth().defaultWeight()) {
                        for (c in 0 until columns) {
                            Box(GlanceModifier.defaultWeight().fillMaxHeight(), contentAlignment = Alignment.Center) {
                                Dot(r * columns + c < data.dots, dot, theme)
                            }
                        }
                    }
                }
            }
        }
        date?.let { Word(data.subtitle.orEmpty(), it, theme.color(Token.Ink4), FontWeight.Medium) }
    }
}

@Composable
private fun Dot(on: Boolean, size: Dp, theme: WidgetTheme) = Image(
    ImageProvider(if (on) R.drawable.w_dot_on else R.drawable.w_dot_off),
    contentDescription = null,
    modifier = GlanceModifier.size(size),
    colorFilter = ColorFilter.tint(theme.color(if (on) Token.Accent else Token.Ink4)),
)

@Composable
private fun Word(text: String, size: TextUnit, color: ColorProvider, weight: FontWeight = FontWeight.Bold) = Text(
    text,
    style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = TextAlign.Center),
    maxLines = 1,
)
