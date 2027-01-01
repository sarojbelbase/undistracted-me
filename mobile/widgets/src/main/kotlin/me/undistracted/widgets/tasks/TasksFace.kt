package me.undistracted.widgets.tasks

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
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextDecoration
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
import kotlin.math.floor

// Rank: the first task with its check, how many are left, more rows, add, done rows.

private const val FEATURE = "tasks"

private val TARGET = 48.dp
private val TITLE = 13.sp
private val META = 11.sp
private val SMALL = listOf(12, 11, 10).map { it.sp }
private val NARROW_TITLE = 12.sp

private class Taps(val open: Action?, val add: Action?, val edit: (String) -> Action?)

/** A text that fits: [lines] of [size], [height] tall. */
private class Fitted(val text: String, val size: TextUnit, val lines: Int, val height: Dp)

// Some scripts, as Devanagari, stand taller.
private fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0590..0x1FFF }) line(size) * 1.25f else line(size)

private fun FaceBox.wide(text: String, size: TextUnit, weight: Int) = TextFit.width(text, size, weight, fontScale)

/** [text] on [maxLines] at most, its end left out with "…" when it is longer. `null`: nothing of it fits. */
private fun FaceBox.clipped(text: String, width: Dp, size: TextUnit, weight: Int, maxLines: Int): Fitted? {
    val one = text.replace('\n', ' ').trim()
    var candidate = one
    var max = minOf(one.length, 160)
    if (max < one.length) candidate = TextFit.cut(one, max) + "…"
    while (true) {
        val lines = wrap(candidate, width, size, weight)?.size
        if (lines != null && lines <= maxLines && tall(candidate, size) * lines <= h) {
            return Fitted(candidate, size, lines, tall(candidate, size) * lines)
        }
        max--
        if (max <= 0) return null
        val cut = TextFit.cut(one, max)
        if (cut.isEmpty()) return null
        candidate = "$cut…"
        max = minOf(max, cut.length)
    }
}

/** The first of [texts] that is whole on one line and no taller than [height]. */
private fun FaceBox.words(width: Dp, height: Dp, sizes: List<TextUnit>, vararg texts: String, weight: Int = 500): Fitted? {
    for (text in texts) {
        sizes.firstOrNull { tall(text, it) <= height && wide(text, it, weight) <= width }
            ?.let { return Fitted(text, it, 1, tall(text, it)) }
    }
    return null
}

private class Words(val left: String, val short: String, val word: String, val allDone: String, val name: String, val hidden: String)

@Composable
private fun words(left: Int): Words {
    val context = LocalContext.current
    return Words(
        context.resources.getQuantityString(R.plurals.w_tasks_left, left, left),
        context.getString(R.string.w_tasks_short, left),
        context.getString(R.string.w_tasks_word),
        context.getString(R.string.w_tasks_all_done),
        context.getString(R.string.w_tasks_name),
        context.getString(R.string.w_tasks_hidden),
    )
}

@Composable
internal fun TasksFace(data: TasksFaceData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val taps = Taps(
        open = key?.let { WidgetActions.open(context, FEATURE, it) },
        add = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        edit = { id -> key?.let { WidgetActions.dialog(context, FEATURE, it, id) } },
    )
    if (data.left == 0 && data.finished == 0) {
        States.Empty(
            box, theme, UmIcons.CheckCircleFill, context.getString(R.string.w_tasks_none),
            context.getString(R.string.w_tasks_none_line), context.getString(R.string.w_tasks_add), taps.add,
        )
        return
    }
    val words = words(data.left)
    val said = "${if (data.left > 0) words.left else words.allDone}. ${context.getString(R.string.w_tasks_open)}"
    // Too small for a check and a title: the card is the tap.
    if (box.h < 56.dp || box.w < 100.dp) {
        WidgetCard(theme, box, taps.open, said, alignment = Alignment.Center) {
            val figure = if (data.left > 0) {
                box.words(box.innerWidth, box.innerHeight, listOf(28, 24, 20, 16, 12).map { it.sp }, "${data.left}", weight = 700)
            } else {
                null
            }
            if (figure != null) {
                Line(figure, theme.color(Token.Ink1), FontWeight.Bold)
            } else {
                Icon(theme, UmIcons.CheckCircleFill, 24.dp, Token.Accent)
            }
        }
        return
    }
    WidgetCard(theme, box, padded = false) {
        when {
            box.shape == Shape.Tile -> Tile(data, words, said, box, theme, taps)
            box.shape == Shape.Strip -> Strip(data, words, said, box, theme, taps)
            box.shape == Shape.Wide && box.h < 220.dp -> Split(data, words, said, box, theme, taps)
            else -> Stack(data, words, said, box, theme, taps)
        }
    }
}

/** The first task over its check and the count. */
@Composable
private fun Tile(data: TasksFaceData, words: Words, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val width = box.w - 16.dp
    val height = box.h - 12.dp
    val task = data.open.firstOrNull()
    val room = height - TARGET
    val shown = task?.title ?: if (data.hidden && data.left > 0) words.hidden else words.allDone
    val title = box.clipped(shown, width, NARROW_TITLE, 500, 2)?.takeIf { it.height <= room }
        ?: box.clipped(shown, width, 11.sp, 500, 1)?.takeIf { it.height <= room }
    Column(
        GlanceModifier.fillMaxSize().padding(horizontal = 8.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            GlanceModifier.fillMaxWidth().defaultWeight()
                .target(task?.let { taps.edit(it.id) } ?: taps.open, task?.title ?: said),
            contentAlignment = Alignment.Center,
        ) {
            title?.let { Line(it, theme.color(Token.Ink2), FontWeight.Medium, TextAlign.Center) }
        }
        Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
            if (task != null) Check(task, TARGET, TARGET, theme) else Add(theme, taps, TARGET)
            val rest = width - TARGET
            val number = if (data.left > 0) "${data.left}" else "${data.finished}"
            val figure = box.words(rest, TARGET, listOf(20, 18, 16, 14, 12).map { it.sp }, number, weight = 700)
            val label = box.words(
                rest, TARGET - (figure?.height ?: 0.dp), SMALL,
                if (data.left > 0) words.word else LocalContext.current.getString(R.string.w_tasks_done_word),
            )
            Column(
                GlanceModifier.defaultWeight().height(TARGET).target(taps.open, said),
                verticalAlignment = Alignment.CenterVertically,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                figure?.let { Line(it, theme.color(Token.Ink1), FontWeight.Bold) }
                label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
            }
        }
    }
}

/** One row: the check, the task with the count under it and the add button. */
@Composable
private fun Strip(data: TasksFaceData, words: Words, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val height = box.innerHeight
    val target = min(TARGET, height)
    val task = data.open.firstOrNull()
    val add = box.w - TARGET - TARGET - 16.dp >= 104.dp || task == null
    val width = box.w - 4.dp - TARGET - 8.dp - if (add) TARGET else 0.dp
    val shown = task?.title ?: if (data.hidden && data.left > 0) words.hidden else words.allDone
    val title = box.clipped(shown, width, TITLE, 500, 1)
    val rest = height - (title?.height ?: 0.dp)
    val count = if (data.left > 0) words.left else LocalContext.current.getString(R.string.w_tasks_done, data.finished)
    val due = task?.due
    val meta = box.words(width, rest, listOf(META, 10.sp), *listOfNotNull(due?.let { "$count · $it" }, count, words.short).toTypedArray())
    Row(GlanceModifier.fillMaxSize().padding(start = 4.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (task != null) {
            Check(task, TARGET, target, theme)
        } else {
            Box(GlanceModifier.width(TARGET).height(target), contentAlignment = Alignment.Center) {
                Icon(theme, if (data.hidden) UmIcons.EyeSlashFill else UmIcons.CheckCircleFill, 20.dp, Token.Accent)
            }
        }
        Column(
            GlanceModifier.defaultWeight().fillMaxHeight()
                .target(task?.let { taps.edit(it.id) } ?: taps.open, task?.title ?: said),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            title?.let { Line(it, theme.color(Token.Ink2), FontWeight.Medium) }
            meta?.let {
                // Red only while the overdue day is in the line.
                val late = task?.tone == "overdue" && due != null && due in it.text
                Line(it, theme.color(if (late) Token.Danger else Token.Ink4), FontWeight.Medium)
            }
        }
        if (add) Add(theme, taps, target)
    }
}

/** A low wide card: the count and the button on the left, the rows on the right. */
@Composable
private fun Split(data: TasksFaceData, words: Words, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val left = 96.dp
    val padY = 8.dp
    val height = box.h - padY * 2
    val figure = box.words(left, height - TARGET, listOf(32, 28, 24, 20).map { it.sp }, if (data.left > 0) "${data.left}" else "${data.finished}", weight = 700)
    val label = box.words(
        left, height - TARGET - (figure?.height ?: 0.dp), SMALL,
        if (data.left > 0) LocalContext.current.resources.getQuantityString(R.plurals.w_tasks_word_left, data.left)
        else words.allDone,
    )
    Row(GlanceModifier.fillMaxSize().padding(vertical = padY)) {
        Column(GlanceModifier.width(left + 12.dp).fillMaxHeight().padding(start = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(
                GlanceModifier.fillMaxWidth().defaultWeight().target(taps.open, said),
                verticalAlignment = Alignment.CenterVertically,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                figure?.let { Line(it, theme.color(Token.Ink1), FontWeight.Bold) }
                label?.let { Line(it, theme.color(Token.Ink3), FontWeight.Medium) }
            }
            Add(theme, taps, TARGET)
        }
        Column(GlanceModifier.defaultWeight().fillMaxHeight()) {
            Items(data, box, box.w - left - 12.dp, height, theme, taps, sections = false)
        }
    }
}

/** The header over the rows. */
@Composable
private fun Stack(data: TasksFaceData, words: Words, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val narrow = box.w < 150.dp
    val padY = if (box.h >= 180.dp && !narrow) 8.dp else 4.dp
    val free = box.h - padY * 2 - TARGET - 1.dp
    Column(GlanceModifier.fillMaxSize().padding(vertical = padY)) {
        Header(data, words, said, box, theme, taps, narrow)
        Box(GlanceModifier.fillMaxWidth().height(1.dp).padding(horizontal = box.padX)) {
            Box(GlanceModifier.fillMaxSize().background(theme.color(Token.Divider))) {}
        }
        Items(data, box, box.w, free, theme, taps, sections = true)
    }
}

@Composable
private fun Header(data: TasksFaceData, words: Words, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps, narrow: Boolean) {
    val start = if (narrow) 10.dp else box.padX
    val end = if (narrow) 4.dp else box.padX - 6.dp
    var room = box.w - start - end - TARGET
    val mark = data.offline && !narrow
    if (mark) room -= 24.dp
    val icon = !narrow
    if (icon) room -= 24.dp
    val counts = when {
        data.left == 0 -> listOf(words.allDone)
        narrow -> listOf(words.short, "${data.left}")
        else -> listOf(words.left, words.short, "${data.left}")
    }.toTypedArray()
    // The name only where the count still fits beside it.
    val name = if (narrow) {
        null
    } else {
        val kept = box.wide(if (data.left == 0) words.allDone else words.short, 12.sp, 500) + 8.dp
        box.words(room - kept, TARGET, listOf(16, 14).map { it.sp }, words.name, weight = 700)
    }
    name?.let { room -= box.wide(it.text, it.size, 700) + 8.dp }
    val count = box.words(room, TARGET, listOf(13, 12, 11, 10).map { it.sp }, *counts, weight = if (narrow) 700 else 500)
    Row(GlanceModifier.fillMaxWidth().height(TARGET).padding(start = start, end = end), verticalAlignment = Alignment.CenterVertically) {
        Row(GlanceModifier.defaultWeight().height(TARGET).target(taps.open, said), verticalAlignment = Alignment.CenterVertically) {
            if (icon) {
                Icon(theme, UmIcons.CheckCircleFill, 16.dp, Token.Accent)
                Spacer(GlanceModifier.width(8.dp))
            }
            name?.let {
                Line(it, theme.color(Token.Ink1), FontWeight.Bold)
                if (count != null) Spacer(GlanceModifier.width(8.dp))
            }
            count?.let { Line(it, theme.color(if (narrow) Token.Ink1 else Token.Ink4), if (narrow) FontWeight.Bold else FontWeight.Medium) }
        }
        if (mark) {
            Image(
                ImageProvider(UmIcons.Globe),
                contentDescription = LocalContext.current.getString(R.string.w_offline_title),
                modifier = GlanceModifier.size(16.dp),
                colorFilter = ColorFilter.tint(theme.color(Token.Ink4)),
            )
            Spacer(GlanceModifier.width(8.dp))
        }
        Add(theme, taps, TARGET)
    }
}

/** One line of the list: a task, or the name of the done ones. */
private class Item(val task: TaskLine?, val title: Fitted, val due: Fitted?, val side: Boolean, val height: Dp)

private class Columns(val check: Dp, val start: Dp, val end: Dp, val title: TextUnit, val maxLines: Int) {
    fun text(width: Dp) = width - start - check - end
}

private fun FaceBox.columns(width: Dp): Columns = when {
    width < 150.dp -> Columns(32.dp, 2.dp, 6.dp, NARROW_TITLE, 2)
    else -> Columns(TARGET, max(0.dp, padX - 15.dp), max(8.dp, padX - 2.dp), TITLE, 2)
}

private fun FaceBox.item(task: TaskLine, width: Dp, columns: Columns, maxHeight: Dp): Item? {
    val room = columns.text(width)
    val wanted = task.due
    val side = wanted != null && width >= 250.dp
    val due = wanted?.let { words(if (side) room * 0.35f else room, line(META) * 1.25f, listOf(META, 10.sp), it) }
    val titleRoom = if (side && due != null) room - wide(due.text, due.size, 500) - 10.dp else room
    // Two lines and the date, then less of both. A whole title goes before the date.
    var best: Item? = null
    for ((lines, dated) in listOf(columns.maxLines to true, 1 to true, columns.maxLines to false, 1 to false)) {
        val title = clipped(task.title, titleRoom, columns.title, 500, lines) ?: continue
        val under = if (!side && dated) due else null
        val height = max(TARGET, title.height + (under?.height ?: 0.dp) + 6.dp)
        if (height > maxHeight) continue
        val item = Item(task, title, if (side || dated) due else null, side, height)
        if (!title.text.endsWith("…")) return item
        if (best == null || title.text.length > best.title.text.length) best = item
    }
    return best
}

/** The open tasks and, when all of them are there, the done ones, as many whole rows as fit in [free]. */
@Composable
private fun Items(data: TasksFaceData, box: FaceBox, width: Dp, free: Dp, theme: WidgetTheme, taps: Taps, sections: Boolean) {
    val context = LocalContext.current
    if (data.hidden) {
        val words = box.words(width - box.padX * 2, free, SMALL, context.getString(R.string.w_tasks_hidden)) ?: return
        Box(GlanceModifier.fillMaxWidth().height(free), contentAlignment = Alignment.Center) {
            Line(words, theme.color(Token.Ink4), FontWeight.Medium)
        }
        return
    }
    val columns = box.columns(width)
    val items = mutableListOf<Item>()
    var used = 0.dp
    fun add(item: Item?): Boolean {
        if (item == null || used + item.height > free) return false
        val stub = item.task != null && item.title.text.endsWith("…") && item.title.text.length < 8
        if (stub && items.isNotEmpty()) return false
        items += item
        used += item.height
        return true
    }

    fun label(text: String): Item? {
        val fitted = box.words(width - box.padX * 2, free - used, SMALL, text) ?: return null
        return Item(null, fitted, null, false, fitted.height + 8.dp)
    }

    var all = true
    for (task in data.open) {
        if (!add(box.item(task, width, columns, free - used))) {
            all = false
            break
        }
    }
    if (data.left > data.open.size) all = false
    if (all && data.done.isNotEmpty()) {
        // The name of the done ones only with a row under it.
        val title = if (sections) label(context.getString(R.string.w_tasks_done, data.finished)) else null
        val first = box.item(data.done.first(), width, columns, free - used - (title?.height ?: 0.dp))
        if (first != null) {
            add(title)
            for (task in data.done) {
                if (!add(box.item(task, width, columns, free - used))) {
                    all = false
                    break
                }
            }
        }
    }
    // A cut list shares what is left over, so it ends at the foot of the card.
    val rows = items.count { it.task != null }
    val more = !all && rows > 0
    // Whole dp and a little less, so that rounding to pixels never pushes a row out.
    val spare = if (more) floor(((free - used - 2.dp) / rows.toFloat()).value).coerceIn(0f, 32f).dp else 0.dp

    // A column holds 10 views at most.
    for (group in items.chunked(10)) {
        Column(GlanceModifier.fillMaxWidth()) {
            for (item in group) {
                if (item.task == null) {
                    Box(
                        GlanceModifier.fillMaxWidth().height(item.height).padding(horizontal = box.padX),
                        contentAlignment = Alignment.BottomStart,
                    ) { Line(item.title, theme.color(Token.Ink4), FontWeight.Medium) }
                } else {
                    TaskRowView(item, item.task, item.height + spare, columns, theme, taps)
                }
            }
        }
    }
}

@Composable
private fun TaskRowView(item: Item, task: TaskLine, height: Dp, columns: Columns, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val tone = when (task.tone) {
        "overdue" -> Token.Danger
        "today" -> Token.Accent
        else -> Token.Ink4
    }
    val date = task.due?.let { if (task.tone == "overdue") "${context.getString(R.string.w_tasks_overdue)} $it" else it }
    Row(
        GlanceModifier.fillMaxWidth().height(height).padding(start = columns.start, end = columns.end),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Check(task, columns.check, height, theme)
        Row(
            GlanceModifier.defaultWeight().fillMaxHeight()
                .target(taps.edit(task.id), listOfNotNull(task.title, date).joinToString(", ")),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(GlanceModifier.defaultWeight()) {
                Line(item.title, theme.color(if (task.done) Token.Ink4 else Token.Ink2), FontWeight.Medium, struck = task.done)
                if (!item.side) item.due?.let { Line(it, theme.color(tone), FontWeight.Medium) }
            }
            if (item.side) {
                item.due?.let {
                    Spacer(GlanceModifier.width(8.dp))
                    Line(it, theme.color(tone), FontWeight.Medium)
                }
            }
        }
    }
}

@Composable
private fun Check(task: TaskLine, width: Dp, height: Dp, theme: WidgetTheme) {
    val name = LocalContext.current.getString(
        if (task.done) R.string.w_tasks_check_open else R.string.w_tasks_check_done,
        task.title,
    )
    val tap = actionRunCallback<TickTask>(
        actionParametersOf(TASK_ID to task.id, TASK_DONE to !task.done, TASK_LOCAL to task.local),
    )
    Box(
        GlanceModifier.width(width).height(height)
            .target(if (LocalWidgetKey.current != null) tap else null, name),
        contentAlignment = Alignment.Center,
    ) {
        Box(GlanceModifier.size(18.dp), contentAlignment = Alignment.Center) {
            Image(
                ImageProvider(if (task.done) R.drawable.w_tasks_box_on else R.drawable.w_tasks_box),
                contentDescription = null,
                modifier = GlanceModifier.size(18.dp),
                colorFilter = ColorFilter.tint(theme.color(if (task.done) Token.Accent else Token.Ink4)),
            )
            if (task.done) Icon(theme, UmIcons.Check2, 14.dp, Token.AccentFg)
        }
    }
}

/** A target of [size] with the button drawn inside it. */
@Composable
private fun Add(theme: WidgetTheme, taps: Taps, size: Dp) {
    val name = LocalContext.current.getString(R.string.w_tasks_add)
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
    weight: FontWeight,
    align: TextAlign = TextAlign.Start,
    struck: Boolean = false,
) = Text(
    part.text,
    style = TextStyle(
        color = color,
        fontSize = part.size,
        fontWeight = weight,
        textAlign = align,
        textDecoration = if (struck) TextDecoration.LineThrough else null,
    ),
    maxLines = part.lines,
)
