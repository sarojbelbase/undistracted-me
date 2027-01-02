package me.undistracted.widgets.subscriptions

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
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
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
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
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the next bill or the total of a month, the add button, the rows by next date, "n more".

private const val FEATURE = "subscriptions"

private val TARGET = 48.dp
private val GAP = 8.dp
private val AVATAR = 28.dp

private val TITLE = 13.sp
private val DETAIL = 11.sp
private val SMALL = listOf(12, 11, 10).map { it.sp }

private class Taps(val open: Action?, val add: Action?, val edit: (String) -> Action?)

private class Fitted(val text: String, val size: TextUnit, val lines: Int = 1)

/** The height of one line of [text]: some scripts stand taller. */
private fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0590..0x1FFF }) line(size) * 1.25f else line(size)

private fun FaceBox.height(part: Fitted?): Dp = part?.let { tall(it.text, it.size) * it.lines } ?: 0.dp

private fun FaceBox.wide(text: String, size: TextUnit, weight: Int = 700) = TextFit.width(text, size, weight, fontScale)

/** The whole amount at the largest size it fits, then the short one. */
private fun FaceBox.money(amount: SubsMoney, width: Dp, height: Dp, sizes: List<TextUnit>): Fitted? {
    fun first(text: String, among: List<TextUnit>) =
        among.firstOrNull { tall(text, it) <= height && wide(text, it) <= width }?.let { Fitted(text, it) }
    return first(amount.full, sizes.filter { it >= 18.sp }) ?: first(amount.short, sizes) ?: first(amount.full, sizes)
}

/** [text] whole on one line at the largest size it fits. */
private fun FaceBox.words(text: String, width: Dp, height: Dp, sizes: List<TextUnit> = SMALL, weight: Int = 500): Fitted? =
    sizes.firstOrNull { tall(text, it) <= height && wide(text, it, weight) <= width }?.let { Fitted(text, it) }

/** [text] whole, or its start with "…". */
private fun FaceBox.shortened(text: String, width: Dp, size: TextUnit, weight: Int): String? {
    val one = text.replace('\n', ' ')
    if (wide(one, size, weight) <= width) return one
    var max = one.length - 1
    while (max > 0) {
        val cut = TextFit.cut(one, max)
        if (cut.isEmpty()) break
        if (wide("$cut…", size, weight) <= width) return "$cut…"
        max = cut.length - 1
    }
    return null
}

/** What the smallest cards say, as the tile of the extension: a total of a month or the next bill. */
private class Glance(val name: String?, val money: SubsMoney?, val label: String, val more: String?)

@Composable
private fun glance(data: SubsData): Glance {
    val context = LocalContext.current
    val total = data.totals.firstOrNull()
    if (data.showTotal && total != null) {
        val more = when {
            data.currencies == 2 -> context.getString(R.string.w_subscriptions_and, data.totals[1].full)
            data.currencies > 2 -> context.resources.getQuantityString(
                R.plurals.w_subscriptions_others, data.currencies - 1, data.currencies - 1,
            )
            else -> null
        }
        return Glance(null, total, context.getString(R.string.w_subscriptions_month), more)
    }
    val next = data.rows.first()
    val label = if (next.paused) context.getString(R.string.w_subscriptions_paused) else next.due
    return Glance(next.name, null, label, null)
}

private fun Glance.said(): String = listOfNotNull(name ?: money?.full, label, more).filter { it.isNotEmpty() }.joinToString(" ")

@Composable
internal fun SubscriptionsFace(data: SubsData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val taps = Taps(
        open = key?.let { WidgetActions.open(context, FEATURE, it) },
        add = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        edit = { id -> key?.let { WidgetActions.dialog(context, FEATURE, it, id) } },
    )
    if (data.rows.isEmpty()) {
        States.Empty(
            box, theme, UmIcons.CreditCard2FrontFill, context.getString(R.string.w_subscriptions_empty),
            context.getString(R.string.w_subscriptions_empty_line), context.getString(R.string.w_subscriptions_add), taps.add,
        )
        return
    }
    val open = context.getString(R.string.w_subscriptions_open)
    val glance = glance(data)
    when {
        box.h < 56.dp || box.w < 72.dp || box.shape == Shape.Tile ->
            WidgetCard(theme, box, taps.open, "${glance.said()}. $open", alignment = Alignment.Center) {
                Tile(glance, box, theme)
            }
        box.shape == Shape.Strip -> WidgetCard(theme, box) { Strip(glance, "${glance.said()}. $open", box, theme, taps) }
        else -> WidgetCard(theme, box) { Card(data, box, theme, taps) }
    }
}

@Composable
private fun Tile(glance: Glance, box: FaceBox, theme: WidgetTheme) {
    val width = box.innerWidth
    val height = box.innerHeight
    val label = box.words(glance.label, width, height - box.line(12.sp))
    val room = height - box.height(label)
    val head = if (glance.money != null) {
        box.money(glance.money, width, room, Steps.figure.filter { it <= 32.sp } + Steps.heading)
    } else {
        // A name takes two lines at most, then it is cut.
        val name = glance.name.orEmpty()
        Steps.heading.firstNotNullOfOrNull { size ->
            box.wrap(name, width, size, 700)?.size?.takeIf { it <= 2 && box.tall(name, size) * it <= room }
                ?.let { Fitted(name, size, it) }
        } ?: box.shortened(name, width, 12.sp, 700)?.takeIf { box.tall(it, 12.sp) <= room }?.let { Fitted(it, 12.sp) }
    }
    val more = glance.more?.let { box.words(it, width, room - box.height(head)) }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (head != null) {
            Line(head, theme.color(Token.Ink1), align = TextAlign.Center)
        } else {
            Icon(theme, UmIcons.CreditCard2FrontFill, 20.dp, Token.Ink3)
        }
        label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium, TextAlign.Center) }
        more?.let { Line(it, theme.color(Token.Ink4), FontWeight.Medium, TextAlign.Center) }
    }
}

@Composable
private fun Strip(glance: Glance, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val height = box.innerHeight
    val button = min(TARGET, height)
    val width = box.innerWidth - button - GAP
    val full = glance.money
    val head = if (full != null) {
        box.money(full, width, height - box.line(10.sp), Steps.figure.filter { it <= 24.sp })
            ?: box.money(full, width, height, Steps.figure.filter { it <= 24.sp })
    } else {
        box.shortened(glance.name.orEmpty(), width, TITLE, 700)?.let { Fitted(it, TITLE) }
    }
    val rest = height - box.height(head)
    val both = glance.more?.let { "${glance.label} $it" }
    val label = both?.let { box.words(it, width, rest) } ?: box.words(glance.label, width, rest)
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Column(GlanceModifier.defaultWeight().height(height).target(taps.open, said), verticalAlignment = Alignment.CenterVertically) {
            head?.let { Line(it, theme.color(Token.Ink1)) }
            label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
        }
        Spacer(GlanceModifier.width(GAP))
        Add(theme, taps, button)
    }
}

/** The rows, under the name of the widget when there is room for both, else beside the add button. */
@Composable
private fun Card(data: SubsData, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val height = box.innerHeight
    val rowHeight = androidx.compose.ui.unit.max(TARGET, box.line(TITLE) + box.line(DETAIL) + 4.dp)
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
                    for (row in group) SubsLine(row, rowHeight.coerceAtMost(free), width, box, theme, taps)
                }
            }
            if (showFoot) {
                val words = context.getString(R.string.w_subscriptions_more, hidden)
                val open = context.getString(R.string.w_subscriptions_open)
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
            Add(theme, taps, TARGET)
        }
    }
}

@Composable
private fun Header(box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val open = context.getString(R.string.w_subscriptions_open)
    val name = box.words(
        context.getString(R.string.w_subscriptions_name), box.innerWidth - TARGET - 24.dp, TARGET,
        listOf(16.sp, 14.sp, 12.sp, 11.sp), 700,
    )
    Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
        Row(GlanceModifier.defaultWeight().height(TARGET).target(taps.open, open), verticalAlignment = Alignment.CenterVertically) {
            Icon(theme, UmIcons.CreditCard2FrontFill, 16.dp, Token.Accent)
            Spacer(GlanceModifier.width(8.dp))
            name?.let { Line(it, theme.color(Token.Ink2)) }
        }
        Add(theme, taps, TARGET)
    }
}

/** The first letter on the color of the service. In Retro the tile is ink and the letter the card. */
@Composable
private fun Avatar(row: SubsRow, box: FaceBox, theme: WidgetTheme) {
    val brand = runCatching { Color(android.graphics.Color.parseColor(row.color)) }.getOrDefault(Color.Gray)
    fun letterOn(colors: UmColors) = if (colors.mono(brand) == brand) colors.onSolid else colors.cardBg
    Box(
        GlanceModifier.size(AVATAR)
            .background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.mono(brand)))
            .cornerRadius(8.dp),
        contentAlignment = Alignment.Center,
    ) {
        val name = row.name.trim()
        val letter = if (name.isEmpty()) "" else String(Character.toChars(name.codePointAt(0))).uppercase()
        // The tile does not grow with the font of the phone.
        box.words(letter, AVATAR, AVATAR, listOf(13.sp, 11.sp, 9.sp, 7.sp), 700)?.let {
            Line(it, DayNight(day = letterOn(theme.day), night = letterOn(theme.night)))
        }
    }
}

@Composable
private fun SubsLine(row: SubsRow, height: Dp, width: Dp, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val two = height >= box.line(TITLE) + box.line(DETAIL)
    val avatar = width >= 132.dp
    var room = width - if (avatar) AVATAR + GAP else 0.dp
    val due = if (row.paused) LocalContext.current.getString(R.string.w_subscriptions_paused) else row.due
    // Narrow: the next bill goes under the name, in place of the price.
    val beside = width >= 200.dp * box.fontScale.coerceAtMost(1.5f)
    val dueBeside = due.takeIf { beside && it.isNotEmpty() }?.let { box.words(it, room * 0.5f, height, SMALL, 700) }
    dueBeside?.let { room -= box.wide(it.text, it.size) + GAP }
    val under = if (beside) {
        box.words(row.price, room, height, SMALL)
    } else {
        box.words(due, room, height, SMALL) ?: box.words(row.price, room, height, SMALL)
    }
    val title = box.shortened(row.name, room, TITLE, 500)
    val tone = when {
        row.paused -> Token.Ink4
        row.tone == "today" -> Token.Accent
        row.tone == "far" -> Token.Ink3
        else -> Token.Ink1
    }
    val said = listOf(row.name, row.price, due).filter { it.isNotEmpty() }.joinToString(", ")
    Row(GlanceModifier.fillMaxWidth().height(height).target(taps.edit(row.id), said), verticalAlignment = Alignment.CenterVertically) {
        if (avatar) {
            Avatar(row, box, theme)
            Spacer(GlanceModifier.width(GAP))
        }
        Column(GlanceModifier.defaultWeight()) {
            title?.let { Line(Fitted(it, TITLE), theme.color(if (row.paused) Token.Ink4 else Token.Ink2), FontWeight.Medium) }
            if (two) under?.let { Line(it, theme.color(Token.Ink4), FontWeight.Medium) }
        }
        dueBeside?.let {
            Spacer(GlanceModifier.width(GAP))
            Line(it, theme.color(tone))
        }
    }
}

/** A target of [size] with the button drawn inside it. */
@Composable
private fun Add(theme: WidgetTheme, taps: Taps, size: Dp) {
    val name = LocalContext.current.getString(R.string.w_subscriptions_add)
    Box(GlanceModifier.size(size).target(taps.add, name), contentAlignment = Alignment.Center) {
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

private fun GlanceModifier.target(action: Action?, name: String): GlanceModifier =
    (if (action != null) clickable(action) else this).semantics { contentDescription = name }

@Composable
private fun Icon(theme: WidgetTheme, icon: Int, size: Dp, color: Token) = Image(
    ImageProvider(icon),
    contentDescription = null,
    modifier = GlanceModifier.size(size),
    colorFilter = ColorFilter.tint(theme.color(color)),
)

@Composable
private fun Line(
    part: Fitted,
    color: ColorProvider,
    weight: FontWeight = FontWeight.Bold,
    align: TextAlign = TextAlign.Start,
) = Text(
    part.text,
    style = TextStyle(color = color, fontSize = part.size, fontWeight = weight, textAlign = align),
    maxLines = part.lines,
)
