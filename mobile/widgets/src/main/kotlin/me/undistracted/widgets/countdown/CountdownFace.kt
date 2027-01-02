package me.undistracted.widgets.countdown

import android.content.res.Configuration
import android.os.Build
import android.os.SystemClock
import android.util.TypedValue
import android.widget.RemoteViews
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.appwidget.AndroidRemoteViews
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.TextAlign
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.States
import me.undistracted.widgets.core.Steps
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the number and its unit, the title, the date, the add button.

private const val FEATURE = "countdown"

/** The widest the running clock gets. */
private const val CLOCK = "00:00:00"

private val GAP = 8.dp
private val TITLE = listOf(16, 14, 13, 12).map { it.sp }

/** The figure: a number, a word or the running clock, and the line under it. */
private class Figure(val head: Fitted?, val clock: TextUnit?, val under: Fitted?) {
    fun height(box: FaceBox): Dp = box.height(head) + (clock?.let { box.line(it) } ?: 0.dp) + box.height(under)
}

private fun FaceBox.figure(data: CountData, width: Dp, height: Dp, sizes: List<TextUnit>): Figure? {
    val unit = if (data.until != 0L) "until" else data.unit
    val room = { size: TextUnit -> line(size) + if (unit.isEmpty()) 0.dp else line(10.sp) }
    if (data.until != 0L) {
        val size = sizes.firstOrNull { room(it) <= height && wide(CLOCK, it) <= width }
            ?: sizes.lastOrNull()?.takeIf { line(it) <= height && wide(CLOCK, it) <= width } ?: return null
        return Figure(null, size, words(unit, width, height - line(size)))
    }
    val size = sizes.firstOrNull { room(it) <= height && wide(data.big, it) <= width }
    if (size != null) return Figure(Fitted(data.big, size), null, words(unit, width, height - line(size)))
    // No room for the unit: the figure says it by itself, or not at all.
    val head = words(data.big, width, height, sizes) ?: return null
    return Figure(head, null, words(unit, width, height - this.height(head)))
}

@Composable
private fun Draw(figure: Figure, data: CountData, theme: WidgetTheme, align: TextAlign, width: Dp) {
    figure.clock?.let { Clock(data.until, it, width, theme) }
    figure.head?.let { Line(it, theme.color(Token.Ink1), align = align) }
    figure.under?.let { Line(it, theme.color(Token.Accent), align = align) }
}

/** Counts down by itself, so the widget is not drawn again while it runs. */
@Composable
private fun Clock(until: Long, size: TextUnit, width: Dp, theme: WidgetTheme) {
    val context = LocalContext.current
    val views = RemoteViews(context.packageName, R.layout.countdown_clock)
    val id = R.id.countdown_clock
    views.setChronometer(id, until - System.currentTimeMillis() + SystemClock.elapsedRealtime(), null, true)
    views.setChronometerCountDown(id, true)
    views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, size.value)
    val day = theme.day.ink1.toArgb()
    val night = theme.night.ink1.toArgb()
    if (Build.VERSION.SDK_INT >= 31) {
        views.setColorInt(id, "setTextColor", day, night)
    } else {
        val dark = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        views.setTextColor(id, if (dark) night else day)
    }
    AndroidRemoteViews(views, GlanceModifier.width(width))
}

private fun CountData.said(): String =
    listOf(title, if (until != 0L) "" else "$big $unit".trim(), date).filter { it.isNotEmpty() }.joinToString(", ")

@Composable
internal fun CountdownFace(data: CountData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val open = key?.let { WidgetActions.open(context, FEATURE, it) }
    val add = key?.let { WidgetActions.dialog(context, FEATURE, it) }
    if (data.empty) {
        val title = context.getString(if (data.gone) R.string.w_countdown_gone else R.string.w_countdown_empty)
        States.Empty(
            box, theme, UmIcons.HourglassSplit, title, context.getString(R.string.w_countdown_empty_line),
            context.getString(R.string.w_countdown_add), add,
        )
        return
    }
    val said = "${data.said()}. ${context.getString(R.string.w_countdown_open)}"
    when {
        box.h < 56.dp || box.w < 72.dp || box.shape == Shape.Tile ->
            WidgetCard(theme, box, open, said, alignment = Alignment.Center) { Tile(data, box, theme) }
        box.shape == Shape.Strip -> WidgetCard(theme, box, open, said, alignment = Alignment.Center) { Strip(data, box, theme) }
        else -> WidgetCard(theme, box, open, said) { Card(data, box, theme, add) }
    }
}

@Composable
private fun Tile(data: CountData, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val figure = box.figure(data, width, height - box.line(11.sp), Steps.figure.filter { it <= 40.sp } + Steps.heading)
        ?: box.figure(data, width, height, Steps.figure + Steps.heading + Steps.body)
    val title = box.shortened(data.title, width, height - (figure?.height(box) ?: 20.dp), 11.sp)
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (figure != null) Draw(figure, data, theme, TextAlign.Center, width) else Icon(theme, UmIcons.HourglassSplit, minOf(20.dp, height), Token.Ink3)
        title?.let { Line(it, theme.color(Token.Ink2), align = TextAlign.Center) }
    }
}

@Composable
private fun Strip(data: CountData, box: FaceBox, theme: WidgetTheme) {
    val height = box.innerHeight
    val left = box.innerWidth * if (data.until != 0L) 0.5f else 0.4f
    val figure = box.figure(data, left, height, Steps.figure.filter { it <= 32.sp } + Steps.heading + Steps.body)
    val width = box.innerWidth - left - GAP
    val title = box.title(data.title, width, height, TITLE)
    val date = box.words(data.date, width, height - box.height(title), weight = 500)
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Column(GlanceModifier.width(left), horizontalAlignment = Alignment.CenterHorizontally) {
            figure?.let { Draw(it, data, theme, TextAlign.Center, left) }
        }
        Spacer(GlanceModifier.width(GAP))
        Column(GlanceModifier.defaultWeight()) {
            title?.let { Line(it, theme.color(Token.Ink2)) }
            date?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
        }
    }
}

@Composable
private fun Card(data: CountData, box: FaceBox, theme: WidgetTheme, add: androidx.glance.action.Action?) {
    val context = LocalContext.current
    val width = box.innerWidth
    val header = box.innerHeight >= TARGET + box.line(40.sp) + box.line(12.sp) * 2
    val height = if (header) box.innerHeight - TARGET else box.innerHeight
    // The figure first, with room kept for one line of the title.
    val figure = box.figure(data, width, height - box.line(13.sp), Steps.figure + Steps.heading)
        ?: box.figure(data, width, height, Steps.figure + Steps.heading + Steps.body)
    var free = height - (figure?.height(box) ?: 0.dp)
    val title = box.title(data.title, width, free, TITLE)
    free -= box.height(title)
    val date = box.words(data.date, width, free, weight = 500)
    free -= box.height(date)
    val gone = if (data.gone) box.words(context.getString(R.string.w_countdown_gone), width, free, weight = 500) else null
    val name = context.getString(if (data.since) R.string.w_countdown_since else R.string.w_countdown_name)
    Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        if (header) {
            Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
                Icon(theme, UmIcons.HourglassSplit, 16.dp, Token.Accent)
                Spacer(GlanceModifier.width(GAP))
                Column(GlanceModifier.defaultWeight()) {
                    box.words(name, width - TARGET - 24.dp, TARGET, listOf(14.sp, 12.sp, 11.sp))
                        ?.let { Line(it, theme.color(Token.Ink2)) }
                }
                Add(theme, add, TARGET, R.string.w_countdown_add)
            }
        }
        Column(
            GlanceModifier.fillMaxWidth().height(height),
            verticalAlignment = Alignment.CenterVertically,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            figure?.let { Draw(it, data, theme, TextAlign.Center, width) }
            title?.let { Line(it, theme.color(Token.Ink2), align = TextAlign.Center) }
            date?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium, TextAlign.Center) }
            gone?.let { Line(it, theme.color(Token.Ink4), FontWeight.Medium, TextAlign.Center) }
        }
    }
}
