package me.undistracted.widgets.expense

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ColumnScope
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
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
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.States
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the period total, the add button, the budget bar, budget and left, the recent rows.

private const val FEATURE = "expense"

private val TARGET = 48.dp
private val GAP = 8.dp

private val FIGURES = listOf(48, 40, 32, 28, 24, 22, 20, 18, 16, 14, 12, 11, 10).map { it.sp }
private val LABELS = listOf(14, 13, 12, 11, 10).map { it.sp }
private val TITLE = 13.sp
private val DETAIL = 11.sp

private class Taps(val open: Action?, val add: Action?, val edit: (String) -> Action?)

private class Fitted(val text: String, val size: TextUnit)

/** The height of one line of [text]: some scripts, as the one of "د.م.", stand taller. */
private fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0590..0x1FFF }) line(size) * 1.25f else line(size)

private fun FaceBox.height(part: Fitted?): Dp = part?.let { tall(it.text, it.size) } ?: 0.dp

private fun FaceBox.wide(text: String, size: TextUnit, weight: Int = 700) = TextFit.width(text, size, weight, fontScale)

/** The whole amount at the largest size it fits, then the short one, then the whole one smaller. */
private fun FaceBox.money(amount: Money, width: Dp, height: Dp, sizes: List<TextUnit>): Fitted? {
    fun first(text: String, among: List<TextUnit>) =
        among.firstOrNull { tall(text, it) <= height && wide(text, it) <= width }?.let { Fitted(text, it) }
    return first(amount.full, sizes.filter { it >= 18.sp }) ?: first(amount.short, sizes) ?: first(amount.full, sizes)
}

/** The first of [texts] that fits on one line, at the largest size it does. */
private fun FaceBox.words(width: Dp, height: Dp, sizes: List<TextUnit>, vararg texts: String, weight: Int = 500): Fitted? {
    for (text in texts) {
        sizes.firstOrNull { line(it) <= height && wide(text, it, weight) <= width }?.let { return Fitted(text, it) }
    }
    return null
}

/** [text] whole, or its first words with "…" when a note is longer than its row. */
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

private class Labels(val long: String, val spent: String, val short: String)

@Composable
private fun labels(range: String): Labels {
    val context = LocalContext.current
    val ids = when (range) {
        "month" -> Triple(R.string.w_expense_period_month, R.string.w_expense_spent_month, R.string.w_expense_this_month)
        "year" -> Triple(R.string.w_expense_period_year, R.string.w_expense_spent_year, R.string.w_expense_this_year)
        else -> Triple(R.string.w_expense_period_week, R.string.w_expense_spent_week, R.string.w_expense_this_week)
    }
    return Labels(context.getString(ids.first), context.getString(ids.second), context.getString(ids.third))
}

@Composable
internal fun ExpenseFace(data: ExpenseData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val taps = Taps(
        open = key?.let { WidgetActions.open(context, FEATURE, it) },
        add = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        edit = { id -> key?.let { WidgetActions.dialog(context, FEATURE, it, id) } },
    )
    if (data.empty && data.budget == null) {
        States.Empty(
            box, theme, UmIcons.WalletFill, context.getString(R.string.w_expense_empty),
            context.getString(R.string.w_expense_empty_line), context.getString(R.string.w_expense_add), taps.add,
        )
        return
    }
    val labels = labels(data.range)
    val said = "${data.total.full} ${labels.spent}. ${context.getString(R.string.w_expense_open)}"
    // Too low for anything but the figure: the card is the tap.
    if (box.h < 56.dp || box.w < 72.dp) {
        WidgetCard(theme, box, taps.open, said, alignment = Alignment.Center) {
            val figure = box.money(data.total, box.innerWidth, box.innerHeight, FIGURES)
            if (figure != null) {
                Line(figure, theme.color(Token.Ink1))
            } else {
                Icon(theme, UmIcons.WalletFill, 20.dp, Token.Ink3)
            }
        }
        return
    }
    WidgetCard(theme, box) {
        when {
            box.shape == Shape.Tile -> Tile(data, labels, said, box, theme, taps)
            box.shape == Shape.Strip -> Strip(data, labels, said, box, theme, taps)
            box.shape == Shape.Wide && box.h < 220.dp && data.rows.isNotEmpty() -> Split(data, labels, said, box, theme, taps)
            else -> Stack(data, labels, said, box, theme, taps)
        }
    }
}

@Composable
private fun Tile(data: ExpenseData, labels: Labels, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val width = box.innerWidth
    val add = box.innerHeight - TARGET >= box.line(12.sp)
    val room = box.innerHeight - if (add) TARGET else 0.dp
    val figure = box.money(data.total, width, room, FIGURES.filter { it <= 32.sp })
    val rest = room - box.height(figure)
    // One line if there is one, else two, as the tile of the extension wraps it.
    val label = box.words(width, rest, LABELS.filter { it <= 12.sp }, labels.spent)
        ?: LABELS.filter { it <= 12.sp }.firstNotNullOfOrNull { size ->
            box.wrap(labels.spent, width, size, 500)?.takeIf { it.size == 2 && box.line(size) * 2 <= rest }
                ?.let { Fitted(labels.spent, size) }
        }
        ?: box.words(width, rest, LABELS.filter { it <= 12.sp }, labels.short)
    Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(
            GlanceModifier.fillMaxWidth().defaultWeight().target(taps.open, said),
            verticalAlignment = Alignment.CenterVertically,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            figure?.let { Line(it, theme.color(Token.Ink1)) }
            label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium, lines = 2, align = TextAlign.Center) }
        }
        if (add) Add(theme, taps, TARGET)
    }
}

@Composable
private fun Strip(data: ExpenseData, labels: Labels, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val height = box.innerHeight
    val button = min(TARGET, height)
    // A wide strip has room for the budget between the total and the button.
    val middle = if (data.budget != null && box.innerWidth >= 270.dp) 104.dp else 0.dp
    val width = box.innerWidth - button - GAP - if (middle > 0.dp) middle + GAP else 0.dp
    val figure = box.money(data.total, width, height - box.line(10.sp), FIGURES.filter { it <= 24.sp })
        ?: box.money(data.total, width, height, FIGURES.filter { it <= 24.sp })
    val rest = height - box.height(figure)
    val label = box.words(width, rest, LABELS.filter { it <= 12.sp }, labels.long, labels.spent, labels.short)
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Total(figure, label, theme, taps, said, GlanceModifier.defaultWeight().fillMaxHeight())
        if (middle > 0.dp) {
            Spacer(GlanceModifier.width(GAP))
            Column(GlanceModifier.width(middle)) {
                Bar(data, box, theme, middle)
                val left = LocalContext.current.getString(R.string.w_expense_left)
                val amount = data.left ?: data.total
                box.words(middle, height - box.line(DETAIL), LABELS, "$left ${amount.full}", "$left ${amount.short}", amount.short)
                    ?.let { Line(it, theme.color(if (data.over) Token.Danger else Token.Ink3), FontWeight.Medium) }
            }
        }
        Spacer(GlanceModifier.width(GAP))
        Add(theme, taps, button)
    }
}

/** The total and its label, which open the list. */
@Composable
private fun Total(figure: Fitted?, label: Fitted?, theme: WidgetTheme, taps: Taps, said: String, modifier: GlanceModifier) {
    Column(modifier.target(taps.open, said), verticalAlignment = Alignment.CenterVertically) {
        figure?.let { Line(it, theme.color(Token.Ink1)) }
        label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
    }
}

/** The budget and what is left side by side, or one under the other, or only what is left. */
private class Budget(val beside: Boolean, val height: Dp, val leftOnly: Boolean = false)

private fun FaceBox.budget(width: Dp, free: Dp): Budget? {
    val beside = width >= 132.dp * fontScale.coerceAtMost(1.5f)
    val one = line(DETAIL) + line(TITLE)
    val height = if (beside) one else one * 2
    return when {
        height <= free -> Budget(beside, height)
        one <= free -> Budget(false, one, leftOnly = true)
        else -> null
    }
}

private fun FaceBox.barHeight() = line(DETAIL)

@Composable
private fun Stack(data: ExpenseData, labels: Labels, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val width = box.innerWidth
    val height = box.innerHeight
    // The name of the widget, when there is room for it above everything else.
    val header = height >= 360.dp && width >= 220.dp
    val largest = when {
        height >= 360.dp -> 48.sp
        box.shape == Shape.Tall -> 40.sp
        else -> 32.sp
    }
    val sizes = FIGURES.filter { it <= largest }
    // A low card keeps its parts closer.
    val gap = if (height < 130.dp) 4.dp else GAP
    val least = box.line(12.sp)

    // The button is beside the total when the whole amount still fits there, else under it.
    val beside = !header && (width - TARGET - GAP).let { room ->
        box.wide(data.total.full, 20.sp) <= room || (width >= 140.dp && box.wide(data.total.short, 14.sp) <= room)
    }
    val totalWidth = if (beside) width - TARGET - GAP else width
    // Under the total only while the amount keeps its room: the card opens the list anyway.
    val under = !header && !beside && height - TARGET >= box.line(18.sp)
    var free = height - if (header || under) TARGET else 0.dp
    val bar = data.budget != null || height >= 150.dp
    // The figure gives the bar its room, as long as it stays a figure.
    val spared = free - least - box.barHeight() - gap
    val kept = if (bar && spared >= box.line(18.sp)) box.barHeight() + gap else 0.dp
    // The amount goes before its label does.
    val figure = box.money(data.total, totalWidth, free - kept - least, sizes)
        ?: box.money(data.total, totalWidth, free - kept, sizes)
    val label = box.words(totalWidth, free - kept - box.height(figure), LABELS, labels.long, labels.spent, labels.short)
    val total = box.height(figure) + box.height(label)
    val totalHeight = if (beside) max(total, TARGET) else total
    free -= totalHeight

    val showBar = bar && free >= box.barHeight() + gap
    if (showBar) free -= box.barHeight() + gap
    val budget = if (showBar) box.budget(width, free - gap) else null
    budget?.let { free -= it.height + gap }

    // Rows of two lines, or of one where only that fits.
    val two = max(TARGET, box.line(TITLE) + box.line(DETAIL) + 4.dp)
    val one = box.line(TITLE) + 8.dp
    val wide = width >= 120.dp
    var rowHeight = two
    var count = if (wide) box.rows(two, free - gap) else 0
    if (count == 0 && wide && free - gap >= one) {
        rowHeight = one
        count = 1
    }
    count = count.coerceAtMost(data.rows.size)
    // Rows share what is left over, unless there are too few of them to fill it.
    val fill = count > 0 && free - gap - rowHeight * count < rowHeight

    Column(GlanceModifier.fillMaxSize()) {
        if (header) Header(box, theme, taps)
        Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Total(figure, label, theme, taps, said, GlanceModifier.defaultWeight())
            if (beside) Add(theme, taps, TARGET)
        }
        // Under the total it spans the card.
        if (under) Add(theme, taps, TARGET, width)
        // With no rows the budget sits at the foot of the card.
        if (count == 0) Spacer(GlanceModifier.defaultWeight())
        if (showBar) {
            Spacer(GlanceModifier.height(gap))
            Bar(data, box, theme, width)
        }
        if (budget != null) {
            Spacer(GlanceModifier.height(gap))
            BudgetAndLeft(data, budget, box, theme, width)
        }
        if (count > 0) {
            Spacer(GlanceModifier.height(gap))
            Rows(data.rows.take(count), rowHeight, width, fill, box, theme, taps)
        }
    }
}

/** A low wide card: the total and the budget on the left, the recent rows on the right. */
@Composable
private fun Split(data: ExpenseData, labels: Labels, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val height = box.innerHeight
    val left = box.innerWidth * 0.55f
    val right = box.innerWidth - left - 12.dp
    val totalWidth = left - TARGET - GAP
    // The bar comes before the rows, so the figure leaves it room.
    val figure = box.money(data.total, totalWidth, height - box.line(12.sp) - box.barHeight() - 4.dp, FIGURES.filter { it <= 32.sp })
    val label = box.words(totalWidth, height - box.height(figure), LABELS, labels.long, labels.spent, labels.short)
    val total = max(box.height(figure) + box.height(label), TARGET)
    var free = height - total
    val bar = free >= box.barHeight() + 4.dp
    if (bar) free -= box.barHeight() + 4.dp
    val budget = if (bar) box.budget(left, free - 4.dp) else null

    val two = max(TARGET, box.line(TITLE) * 2 + 4.dp)
    val count = box.rows(two, height).coerceAtMost(data.rows.size)

    Row(GlanceModifier.fillMaxSize()) {
        Column(GlanceModifier.width(left).fillMaxHeight()) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Total(figure, label, theme, taps, said, GlanceModifier.defaultWeight())
                Add(theme, taps, TARGET)
            }
            Spacer(GlanceModifier.defaultWeight())
            if (bar) Bar(data, box, theme, left)
            if (budget != null) {
                Spacer(GlanceModifier.height(4.dp))
                BudgetAndLeft(data, budget, box, theme, left)
            }
        }
        Spacer(GlanceModifier.width(12.dp))
        Column(GlanceModifier.defaultWeight().fillMaxHeight()) {
            Rows(data.rows.take(count), two, right, count > 0 && height - two * count < two, box, theme, taps)
        }
    }
}

@Composable
private fun Header(box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val name = box.words(box.innerWidth - TARGET - 24.dp, TARGET, listOf(16.sp, 14.sp, 12.sp), context.getString(R.string.w_expense_name), weight = 700)
    Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
        Icon(theme, UmIcons.WalletFill, 16.dp, Token.Accent)
        Spacer(GlanceModifier.width(8.dp))
        Box(GlanceModifier.defaultWeight()) { name?.let { Line(it, theme.color(Token.Ink2)) } }
        Add(theme, taps, TARGET)
    }
}

/** A target of [size] with the button drawn inside it, [width] wide when that is given. */
@Composable
private fun Add(theme: WidgetTheme, taps: Taps, size: Dp, width: Dp = size) {
    val name = LocalContext.current.getString(R.string.w_expense_add)
    Box(GlanceModifier.width(width).height(size).target(taps.add, name), contentAlignment = Alignment.Center) {
        val face = min(size, 36.dp)
        Box(
            GlanceModifier.width(if (width > size) width else face).height(face)
                .background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.color(Token.Accent)))
                .cornerRadius(8.dp),
            contentAlignment = Alignment.Center,
        ) {
            Icon(theme, UmIcons.PlusLg, face / 2, Token.AccentFg)
        }
    }
}

@Composable
private fun Bar(data: ExpenseData, box: FaceBox, theme: WidgetTheme, width: Dp) {
    val percent = data.percent?.let { "$it%" } ?: "-"
    val color = theme.color(if (data.over) Token.Danger else Token.Ink1)
    // The figure gives way on a bar too short for both.
    val text = box.words(width - 40.dp, box.line(DETAIL), listOf(DETAIL, 10.sp), percent, weight = 700)
    Row(GlanceModifier.width(width).height(box.barHeight()), verticalAlignment = Alignment.CenterVertically) {
        LinearProgressIndicator(
            progress = (data.percent ?: 0).coerceIn(0, 100) / 100f,
            modifier = GlanceModifier.defaultWeight().height(6.dp),
            color = color,
            backgroundColor = theme.color(Token.Surface3),
        )
        text?.let {
            Spacer(GlanceModifier.width(8.dp))
            Line(it, theme.color(if (data.over) Token.Danger else Token.Ink3))
        }
    }
}

@Composable
private fun BudgetAndLeft(data: ExpenseData, budget: Budget, box: FaceBox, theme: WidgetTheme, width: Dp) {
    val context = LocalContext.current
    val unset = context.getString(R.string.w_expense_not_set).let { Money(it, it) }
    val cells = listOf(
        context.getString(R.string.w_expense_budget) to (data.budget ?: unset),
        context.getString(R.string.w_expense_left) to (data.left ?: unset),
    )
    val cell = if (budget.beside) (width - GAP) / 2 else width

    @Composable
    fun Cell(index: Int, modifier: GlanceModifier) {
        val (name, amount) = cells[index]
        val color = when {
            data.budget == null -> Token.Ink4
            index == 1 && data.over -> Token.Danger
            else -> Token.Ink1
        }
        Column(modifier) {
            box.words(cell, box.line(DETAIL), listOf(DETAIL, 10.sp), name)?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
            box.money(amount, cell, box.line(TITLE), listOf(13.sp, 12.sp, 11.sp, 10.sp, 9.sp))?.let { Line(it, theme.color(color)) }
        }
    }
    if (budget.leftOnly) {
        Cell(1, GlanceModifier.width(cell))
    } else if (budget.beside) {
        Row(GlanceModifier.width(width)) {
            Cell(0, GlanceModifier.width(cell))
            Spacer(GlanceModifier.width(GAP))
            Cell(1, GlanceModifier.defaultWeight())
        }
    } else {
        Column {
            Cell(0, GlanceModifier.width(cell))
            Cell(1, GlanceModifier.width(cell))
        }
    }
}

@Composable
private fun ColumnScope.Rows(
    rows: List<ExpenseRow>,
    height: Dp,
    width: Dp,
    fill: Boolean,
    box: FaceBox,
    theme: WidgetTheme,
    taps: Taps,
) {
    // A column holds 10 views at most.
    val groups = rows.chunked(10)
    for (group in groups) {
        Column(if (fill) GlanceModifier.fillMaxWidth().defaultWeight() else GlanceModifier.fillMaxWidth()) {
            for (row in group) {
                val modifier = GlanceModifier.fillMaxWidth().target(taps.edit(row.id), "${row.title}, ${row.amount}, ${row.day}")
                ExpenseLine(row, height, width, box, theme, if (fill) modifier.defaultWeight() else modifier.height(height))
            }
        }
    }
}

@Composable
private fun ExpenseLine(row: ExpenseRow, height: Dp, width: Dp, box: FaceBox, theme: WidgetTheme, modifier: GlanceModifier) {
    val two = height >= box.line(TITLE) + box.line(DETAIL)
    // Narrow: the amount goes under the title.
    val stacked = width < 180.dp && two
    val amountRoom = if (stacked) width else width * 0.5f
    val amount = box.money(Money(row.amount, row.short), amountRoom, box.line(TITLE), listOf(13.sp, 12.sp, 11.sp, 10.sp))
    val taken = if (stacked) 0.dp else (amount?.let { box.wide(it.text, it.size) } ?: 0.dp) + GAP
    val title = box.shortened(row.title, width - taken, TITLE, 500)
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Column(GlanceModifier.defaultWeight()) {
            title?.let { Line(Fitted(it, TITLE), theme.color(Token.Ink2), FontWeight.Medium) }
            if (stacked) {
                amount?.let { Line(it, theme.color(Token.Ink1)) }
            } else if (two && box.wide(row.day, DETAIL, 500) <= width - taken) {
                Line(Fitted(row.day, DETAIL), theme.color(Token.Ink4), FontWeight.Medium)
            }
        }
        if (!stacked && amount != null) {
            Spacer(GlanceModifier.width(GAP))
            Line(amount, theme.color(Token.Ink1))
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
    lines: Int = 1,
    align: TextAlign = TextAlign.Start,
) = Text(
    part.text,
    style = TextStyle(color = color, fontSize = part.size, fontWeight = weight, textAlign = align),
    maxLines = lines,
)
