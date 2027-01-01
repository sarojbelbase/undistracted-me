package me.undistracted.widgets.clock

import android.content.res.Configuration
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.appwidget.AndroidRemoteViews
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import me.undistracted.design.Token
import me.undistracted.design.UmColors
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalAppWidgetId
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the time, am or pm, the extra clocks, the greeting (the weekday in a tile).

private val TIME = listOf(112, 96, 80, 68, 60, 54, 48, 40, 36, 32, 28, 24, 22, 20, 18, 16, 14, 12, 11, 10, 9, 8, 7, 6, 5).map { it.sp }
private val ZONE_TIME = listOf(18, 16, 14, 13, 12, 11).map { it.sp }
private val NAME = listOf(12, 11, 10).map { it.sp }
private val GREETING = listOf(16, 14, 13, 12, 11).map { it.sp }
// A card as large as a tablet page takes larger words and extra clocks.
private val LARGE_GREETING = listOf(24, 20, 18).map { it.sp } + GREETING
private val LARGE_ZONE_TIME = listOf(32, 28, 24).map { it.sp } + ZONE_TIME
private val GAP = 8.dp
private val SIDE = 3.dp

/** The time at one size. [stacked]: am or pm under the time, not beside it. */
private class Time(val size: TextUnit, val period: TextUnit?, val stacked: Boolean, val width: Dp, val height: Dp)

private fun FaceBox.time(size: TextUnit, twelve: Boolean, stacked: Boolean): Time {
    val period = if (twelve) (size.value * 0.36f).coerceIn(9f / fontScale, 28f).coerceAtMost(size.value * 0.8f).sp else null
    val digits = TextFit.width("00:00", size, 700, fontScale)
    val mark = period?.let { TextFit.width("PM", it, 700, fontScale) } ?: 0.dp
    val width = if (stacked || period == null) maxOf(digits, mark) else digits + SIDE + mark
    val height = line(size) + if (stacked && period != null) line(period) else 0.dp
    return Time(size, period, stacked, width, height)
}

/** The largest time that fits: on one line, unless that makes it tiny and under each other is larger. */
private fun FaceBox.largest(width: Dp, height: Dp, twelve: Boolean, max: Float, min: Float): Time? {
    fun first(stacked: Boolean) = TIME.filter { it.value <= max && it.value >= min }
        .map { time(it, twelve, stacked) }
        .firstOrNull { it.width <= width && it.height <= height }
    val line = first(false)
    if (!twelve || (line != null && line.size.value >= 18f / fontScale)) return line
    return listOfNotNull(line, first(true)).maxByOrNull { it.size.value }
}

private class Greeting(val size: TextUnit, val oneLine: Boolean, val height: Dp, val width: Dp)

private val FaceBox.large get() = w >= 440.dp && h >= 360.dp && fontScale <= 1.3f

/** The size under which a time is too small to go with other parts, whatever the font scale. */
private val FaceBox.floor get() = 24f / fontScale

private fun FaceBox.greeting(data: ClockData, width: Dp, maxHeight: Dp): Greeting? {
    val both = "${data.prefix} ${data.label}"
    for (size in if (large) LARGE_GREETING else GREETING) {
        if (line(size) <= maxHeight && TextFit.width(both, size, 700, fontScale) <= width) {
            return Greeting(size, true, line(size), width)
        }
        val a = wrap(data.prefix, width, size, 700)?.size ?: continue
        val b = wrap(data.label, width, size, 700)?.size ?: continue
        if (a + b <= 3 && line(size) * (a + b) <= maxHeight) return Greeting(size, false, line(size) * (a + b), width)
    }
    return null
}

/** The extra clocks, side by side or under each other. */
private class Zones(val size: TextUnit, val name: TextUnit, val across: Boolean, val height: Dp, val each: Dp)

private fun FaceBox.zones(data: ClockData, width: Dp, maxHeight: Dp, across: Boolean, largest: TextUnit = if (large) 32.sp else 18.sp): Zones? {
    val n = data.zones.size
    if (n == 0) return null
    val each = if (across) width / n else width
    for (size in (if (large) LARGE_ZONE_TIME else ZONE_TIME).filter { it <= largest }) {
        val time = time(size, data.twelve, false)
        if (time.width > each - 4.dp) continue
        val name = (if (size >= 24.sp) listOf(18.sp) + NAME else NAME).firstOrNull { s -> data.zones.all { fit(it.name, each - 4.dp, listOf(s), 400) != null } } ?: continue
        val one = line(size) + line(name)
        val height = if (across) one else one * n + 4.dp * (n - 1)
        if (height <= maxHeight) return Zones(size, name, across, height, each)
    }
    return null
}

@Composable
internal fun ClockFace(data: ClockData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val id = LocalAppWidgetId.current
    val said = id?.let {
        "${context.getString(R.string.w_clock_name)}, ${data.weekday}. ${context.getString(R.string.w_opens_settings)}"
    }
    WidgetCard(theme, box, id?.let { WidgetActions.configure(context, it) }, said, alignment = Alignment.Center) {
        val width = box.innerWidth
        val height = box.innerHeight
        when {
            box.shape == Shape.Strip -> Strip(data, box, theme)
            box.shape == Shape.Wide && data.zones.isNotEmpty() -> Wide(data, box, theme)
            box.shape == Shape.Tile -> {
                val day = NAME.firstOrNull { box.fit(data.weekday, width, listOf(it), 700) != null }
                val withDay = day?.let { box.largest(width, height - box.line(it), data.twelve, 40f, 16f) }
                val time = withDay ?: box.largest(width, height, data.twelve, 40f, 5f)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    if (time != null) Clock(theme, time)
                    if (withDay != null) Line(data.weekday, day, theme.color(Token.Ink4), FontWeight.Bold)
                }
            }
            else -> Stacked(data, box, theme)
        }
    }
}

@Composable
private fun Stacked(data: ClockData, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val max = if (box.shape == Shape.Tall) 112f else 68f

    // What goes with the time, best first. A smaller time is better than a lost part.
    var time: Time? = null
    var zones: Zones? = null
    var greeting: Greeting? = null
    val wanted = listOf(true to true, true to false, false to true, false to false)
    for ((withZones, withGreeting) in wanted) {
        if (withZones && data.zones.isEmpty()) continue
        val z = if (!withZones) null else {
            val free = height - box.time(box.floor.sp, data.twelve, false).height - GAP * 2
            box.zones(data, width, free, true) ?: box.zones(data, width, free, false) ?: continue
        }
        val below = z?.let { it.height + GAP * 2 + 1.dp } ?: 0.dp
        val least = box.time(box.floor.sp, data.twelve, false).height
        val g = if (!withGreeting) null else box.greeting(data, width, height - below - least - 4.dp) ?: continue
        val used = below + (g?.let { it.height + 4.dp } ?: 0.dp)
        val t = box.largest(width, height - used, data.twelve, max, if (withZones || withGreeting) box.floor else 5f) ?: continue
        time = t
        zones = z
        greeting = g
        break
    }

    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = GlanceModifier.fillMaxWidth()) {
        time?.let { Clock(theme, it) }
        greeting?.let {
            Spacer(GlanceModifier.height(4.dp))
            Words(data, theme, it)
        }
        zones?.let {
            Spacer(GlanceModifier.height(GAP))
            Box(GlanceModifier.fillMaxWidth().height(1.dp).background(theme.color(Token.Divider))) {}
            Spacer(GlanceModifier.height(GAP))
            ZoneClocks(data, theme, it)
        }
    }
}

// The time and the greeting on the left, the extra clocks on the right.
@Composable
private fun Wide(data: ClockData, box: FaceBox, theme: WidgetTheme) {
    val height = box.innerHeight
    val zones = box.zones(data, box.innerWidth * 0.38f, height, false)
    if (zones == null) {
        Stacked(data, box, theme)
        return
    }
    val left = box.innerWidth - zones.each - GAP * 2
    val least = box.time(box.floor.sp, data.twelve, false).height
    val greeting = box.greeting(data, left, height - least - 4.dp)
    val time = box.largest(left, height - (greeting?.let { it.height + 4.dp } ?: 0.dp), data.twelve, 68f, 5f)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(GlanceModifier.width(left), horizontalAlignment = Alignment.CenterHorizontally) {
            time?.let { Clock(theme, it) }
            greeting?.let {
                Spacer(GlanceModifier.height(4.dp))
                Words(data, theme, it)
            }
        }
        Spacer(GlanceModifier.width(GAP * 2))
        Box(GlanceModifier.width(zones.each)) { ZoneClocks(data, theme, zones) }
    }
}

// Beside the time: the extra clocks. Without them the greeting goes under it.
@Composable
private fun Strip(data: ClockData, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    for (count in data.zones.size downTo 1) {
        val some = data.copy(zones = data.zones.take(count))
        for (size in TIME.filter { it.value in (20f / box.fontScale)..48f }) {
            val time = box.time(size, data.twelve, false)
            if (time.height > height) continue
            val zones = box.zones(some, width - time.width - GAP * 2, height, true, 14.sp) ?: continue
            val beside = width - time.width - GAP * 2
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(GlanceModifier.width(time.width)) { Clock(theme, time) }
                Spacer(GlanceModifier.width(GAP * 2))
                Box(GlanceModifier.width(beside)) { ZoneClocks(some, theme, zones) }
            }
            return
        }
    }
    val least = box.time((20f / box.fontScale).sp, data.twelve, false).height
    val greeting = box.greeting(data, width, height - least)?.takeIf { it.oneLine }
    val time = box.largest(width, height - (greeting?.height ?: 0.dp), data.twelve, 48f, 5f)
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = GlanceModifier.fillMaxWidth()) {
        time?.let { Clock(theme, it) }
        greeting?.let { Words(data, theme, it) }
    }
}

@Composable
private fun Words(data: ClockData, theme: WidgetTheme, greeting: Greeting) {
    if (greeting.oneLine) {
        Row {
            Line("${data.prefix} ", greeting.size, theme.color(Token.Ink3), FontWeight.Medium)
            Line(data.label, greeting.size, theme.color(Token.Accent), FontWeight.Bold)
        }
    } else {
        Line(data.prefix, greeting.size, theme.color(Token.Ink3), FontWeight.Medium, 2)
        Line(data.label, greeting.size, theme.color(Token.Accent), FontWeight.Bold, 2)
    }
}

@Composable
private fun ZoneClocks(data: ClockData, theme: WidgetTheme, zones: Zones) {
    @Composable
    fun One(zone: ZoneRow, modifier: GlanceModifier) {
        Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
            TimeViews(theme, zones.size, if (data.twelve) (zones.size.value * 0.7f).coerceAtLeast(9f).sp else null, false, zone.tz)
            Line(zone.name, zones.name, theme.color(Token.Ink4), FontWeight.Normal)
        }
    }
    if (zones.across) {
        Row(GlanceModifier.fillMaxWidth()) {
            for (zone in data.zones) One(zone, GlanceModifier.defaultWeight())
        }
    } else {
        Column(GlanceModifier.fillMaxWidth()) {
            data.zones.forEachIndexed { i, zone ->
                if (i > 0) Spacer(GlanceModifier.height(4.dp))
                One(zone, GlanceModifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun Line(text: String, size: TextUnit, color: ColorProvider, weight: FontWeight, lines: Int = 1) = Text(
    text,
    style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = TextAlign.Center),
    maxLines = lines,
)

@Composable
private fun Clock(theme: WidgetTheme, time: Time) = TimeViews(theme, time.size, time.period, time.stacked, null)

/** [tz] null is the phone's own zone. */
@Composable
private fun TimeViews(theme: WidgetTheme, size: TextUnit, period: TextUnit?, stacked: Boolean, tz: String?) {
    val context = LocalContext.current
    val layout = if (stacked) R.layout.w_clock_stack else R.layout.w_clock_row
    val views = RemoteViews(context.packageName, layout)
    val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    fun part(id: Int, pattern: String, textSize: TextUnit, color: (UmColors) -> Color) {
        // Both formats the same, so that the phone's own 12 or 24 hour choice does not count.
        views.setCharSequence(id, "setFormat12Hour", pattern)
        views.setCharSequence(id, "setFormat24Hour", pattern)
        if (tz != null) views.setString(id, "setTimeZone", tz)
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, textSize.value)
        val day = color(theme.day).toArgb()
        val dark = color(theme.night).toArgb()
        if (Build.VERSION.SDK_INT >= 31) {
            views.setColorInt(id, "setTextColor", day, dark)
        } else {
            views.setTextColor(id, if (night) dark else day)
        }
    }

    part(R.id.w_time, if (period != null) "hh:mm" else "HH:mm", size) { if (tz == null) it.ink1 else it.ink2 }
    if (period != null) part(R.id.w_period, "a", period) { it.ink4 }
    views.setViewVisibility(R.id.w_period, if (period != null) View.VISIBLE else View.GONE)
    AndroidRemoteViews(views, GlanceModifier.fillMaxWidth())
}

