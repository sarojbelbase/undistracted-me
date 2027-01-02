package me.undistracted.widgets.occasions

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.color.ColorProvider as DayNight
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.TextAlign
import me.undistracted.design.Token
import me.undistracted.design.UmColors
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
import me.undistracted.widgets.countdown.Add
import me.undistracted.widgets.countdown.Fitted
import me.undistracted.widgets.countdown.Icon
import me.undistracted.widgets.countdown.Line
import me.undistracted.widgets.countdown.SMALL
import me.undistracted.widgets.countdown.TARGET
import me.undistracted.widgets.countdown.height
import me.undistracted.widgets.countdown.shortened
import me.undistracted.widgets.countdown.tall
import me.undistracted.widgets.countdown.target
import me.undistracted.widgets.countdown.title
import me.undistracted.widgets.countdown.wide
import me.undistracted.widgets.countdown.words

// Parts by rank: the next name and its days, the add button, the other days, "n more".

private const val FEATURE = "occasions"

private val GAP = 8.dp
private val AVATAR = 28.dp
private val NAME = 13.sp
private val DETAIL = 11.sp

private class Taps(val open: Action?, val add: Action?, val edit: (DayRow) -> Action?)

@Composable
internal fun OccasionsFace(data: DaysData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val open = key?.let { WidgetActions.open(context, FEATURE, it) }
    val taps = Taps(
        open = open,
        add = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        // A day from Google Contacts is changed there, so it opens the list.
        edit = { row -> if (row.own) key?.let { WidgetActions.dialog(context, FEATURE, it, row.id) } else open },
    )
    if (data.rows.isEmpty()) {
        States.Empty(
            box, theme, UmIcons.BalloonFill, context.getString(R.string.w_occasions_empty),
            context.getString(R.string.w_occasions_empty_line), context.getString(R.string.w_occasions_add), taps.add,
        )
        return
    }
    val next = data.rows.first()
    val said = "${next.title}, ${next.due}. ${context.getString(R.string.w_occasions_open)}"
    when {
        box.h < 56.dp || box.w < 72.dp || box.shape == Shape.Tile ->
            WidgetCard(theme, box, taps.open, said, alignment = Alignment.Center) { Tile(next, box, theme) }
        box.shape == Shape.Strip -> WidgetCard(theme, box) { Strip(next, said, box, theme, taps) }
        else -> WidgetCard(theme, box) { Card(data, box, theme, taps) }
    }
}

/** A number of days as a figure, up to two months. Further away the words say it. */
private class Near(val head: String, val unit: String)

private fun near(row: DayRow): Near = if (row.days in 2..60) Near("${row.days}", "days") else Near(row.due, "")

@Composable
private fun Tile(next: DayRow, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val near = near(next)
    val figure = box.words(near.head, width, height - box.line(11.sp), Steps.figure.filter { it <= 40.sp } + Steps.heading + Steps.small)
    var free = height - if (figure != null) box.height(figure) else 20.dp
    val unit = box.words(near.unit, width, free - box.line(11.sp))
    free -= box.height(unit)
    val name = box.shortened(next.name, width, free, 11.sp)
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (figure != null) {
            Line(figure, theme.color(if (next.days == 0L) Token.Accent else Token.Ink1), align = TextAlign.Center)
        } else {
            Icon(theme, UmIcons.BalloonFill, min(20.dp, height), Token.Ink3)
        }
        unit?.let { Line(it, theme.color(Token.Accent), align = TextAlign.Center) }
        name?.let { Line(it, theme.color(Token.Ink2), align = TextAlign.Center) }
    }
}

@Composable
private fun Strip(next: DayRow, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val height = box.innerHeight
    val button = min(TARGET, height)
    val width = box.innerWidth - button - GAP
    val title = box.title(next.title, width, height - box.line(11.sp), listOf(14.sp, 13.sp, 12.sp), 1)
    val due = box.words(next.due, width, height - box.height(title))
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Column(GlanceModifier.defaultWeight().height(height).target(taps.open, said), verticalAlignment = Alignment.CenterVertically) {
            title?.let { Line(it, theme.color(Token.Ink1)) }
            due?.let { Line(it, theme.color(Token.Accent)) }
        }
        Spacer(GlanceModifier.width(GAP))
        Add(theme, taps.add, button, R.string.w_occasions_add)
    }
}

/** The rows, under the name of the widget when there is room for both, else beside the add button. */
@Composable
private fun Card(data: DaysData, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val height = box.innerHeight
    val rowHeight = max(TARGET, box.line(NAME) + box.line(DETAIL) + 4.dp)
    val header = height >= TARGET + rowHeight * 2
    val width = if (header) box.innerWidth else box.innerWidth - TARGET - GAP
    var free = if (header) height - TARGET else height
    var count = box.rows(rowHeight, free).coerceAtLeast(1).coerceAtMost(data.rows.size)
    val foot = box.line(DETAIL) + 8.dp
    // "+n more" takes the place of a row when it has none of its own.
    if (count < data.count && free - rowHeight * count < foot && count > 2) count--
    val hidden = data.count - count
    val showFoot = hidden > 0 && free - rowHeight * count >= foot

    val list: @Composable () -> Unit = {
        Column(GlanceModifier.width(width)) {
            // A column holds 10 views at most.
            for (group in data.rows.take(count).chunked(10)) {
                Column(GlanceModifier.fillMaxWidth()) {
                    for (row in group) DayLine(row, rowHeight.coerceAtMost(free), width, box, theme, taps)
                }
            }
            if (showFoot) {
                val words = context.getString(R.string.w_occasions_more, hidden)
                val open = context.getString(R.string.w_occasions_open)
                Box(GlanceModifier.fillMaxWidth().height(foot).target(taps.open, "$words. $open"), contentAlignment = Alignment.Center) {
                    box.words(words, width, foot)?.let { Line(it, theme.color(Token.Ink3)) }
                }
            }
        }
    }
    if (header) {
        Column(GlanceModifier.fillMaxSize()) {
            Header(box, theme, taps)
            list()
        }
    } else {
        Row(GlanceModifier.fillMaxSize()) {
            list()
            Spacer(GlanceModifier.width(GAP))
            Add(theme, taps.add, TARGET, R.string.w_occasions_add)
        }
    }
}

@Composable
private fun Header(box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val open = context.getString(R.string.w_occasions_open)
    val name = box.words(
        context.getString(R.string.w_occasions_name), box.innerWidth - TARGET - 24.dp, TARGET,
        listOf(16.sp, 14.sp, 12.sp, 11.sp),
    )
    Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
        Row(GlanceModifier.defaultWeight().height(TARGET).target(taps.open, open), verticalAlignment = Alignment.CenterVertically) {
            Icon(theme, UmIcons.BalloonFill, 16.dp, Token.Accent)
            Spacer(GlanceModifier.width(8.dp))
            name?.let { Line(it, theme.color(Token.Ink2)) }
        }
        Add(theme, taps.add, TARGET, R.string.w_occasions_add)
    }
}

/** The first letter on the color of the person. In Retro the tile is ink and the letter the card. */
@Composable
private fun Avatar(row: DayRow, box: FaceBox, theme: WidgetTheme) {
    val own = runCatching { Color(android.graphics.Color.parseColor(row.color)) }.getOrDefault(Color.Gray)
    fun letterOn(colors: UmColors) = if (colors.mono(own) == own) colors.onSolid else colors.cardBg
    Box(
        GlanceModifier.size(AVATAR)
            .background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.mono(own)))
            .cornerRadius(14.dp),
        contentAlignment = Alignment.Center,
    ) {
        box.words(row.letter, AVATAR, AVATAR, listOf(13.sp, 11.sp, 9.sp, 7.sp))?.let {
            Line(it, DayNight(day = letterOn(theme.day), night = letterOn(theme.night)))
        }
    }
}

@Composable
private fun DayLine(row: DayRow, height: Dp, width: Dp, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val two = height >= box.tall(row.name, NAME) + box.line(DETAIL)
    val avatar = width >= 132.dp
    var room = width - if (avatar) AVATAR + GAP else 0.dp
    // Narrow: when it is goes under the name.
    val beside = width >= 200.dp * box.fontScale.coerceAtMost(1.5f)
    val due = if (beside) box.words(row.due, room * 0.45f, height, SMALL) else null
    due?.let { room -= box.wide(it.text, it.size) + GAP }
    val under: Fitted? = if (beside) {
        box.words(row.what, room, height, SMALL, 500) ?: box.shortened(row.what, room, height, DETAIL, 500)
    } else {
        box.words(row.due, room, height, SMALL)
    }
    val name = box.shortened(row.name, room, height, NAME)
    val tone = when {
        row.days == 0L -> Token.Accent
        row.days <= 7 -> Token.Ink1
        else -> Token.Ink3
    }
    val said = "${row.title}, ${row.due}"
    Row(GlanceModifier.fillMaxWidth().height(height).target(taps.edit(row), said), verticalAlignment = Alignment.CenterVertically) {
        if (avatar) {
            Avatar(row, box, theme)
            Spacer(GlanceModifier.width(GAP))
        }
        Column(GlanceModifier.defaultWeight()) {
            name?.let { Line(it, theme.color(Token.Ink2)) }
            if (two) under?.let { Line(it, theme.color(Token.Ink4), FontWeight.Medium) }
        }
        due?.let {
            Spacer(GlanceModifier.width(GAP))
            Line(it, theme.color(tone))
        }
    }
}
