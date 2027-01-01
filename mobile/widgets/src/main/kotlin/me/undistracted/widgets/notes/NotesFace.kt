package me.undistracted.widgets.notes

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
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontFamily
import androidx.glance.text.FontStyle
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import java.text.BreakIterator
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.model.notes.LineKind
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.States
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard

// Parts by rank: the title, the text, "n of N", previous and next, new.

private const val FEATURE = "notes"

private val TARGET = 48.dp
/** The narrowest a button of the foot gets before one is left out. */
private val NARROW = 34.dp
private val GAP = 8.dp
private val BOX_SIDE = 16.dp

private val COUNT = 12.sp

private class Taps(val edit: Action?, val new: Action?, val previous: Action?, val next: Action?, val tick: (NoteRow) -> Action?)

/** The height of one line of [text]: Devanagari stands taller. */
private fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0590..0x1FFF }) line(size) * 1.25f else line(size)

private fun FaceBox.wide(text: String, size: TextUnit, weight: Int) = TextFit.width(text, size, weight, fontScale)

/** [word] broken between letters into pieces no wider than [width], as one very long word has to be. */
private fun FaceBox.pieces(word: String, width: Dp, size: TextUnit, weight: Int): List<String> {
    val letters = BreakIterator.getCharacterInstance().apply { setText(word) }
    val out = mutableListOf<String>()
    var from = 0
    var fits = 0
    var end = letters.next()
    while (end != BreakIterator.DONE) {
        if (wide(word.substring(from, end), size, weight) > width && fits > from) {
            out += word.substring(from, fits)
            from = fits
        }
        fits = end
        end = letters.next()
    }
    out += word.substring(from)
    return out
}

/** [text] in [max] lines at most. What does not fit ends in "…". */
private fun FaceBox.lines(text: String, width: Dp, size: TextUnit, weight: Int, max: Int): List<String> {
    if (max <= 0) return emptyList()
    val out = mutableListOf<String>()
    var line = ""
    for (word in text.split(' ', '\t', '\n').filter { it.isNotEmpty() }) {
        val longer = if (line.isEmpty()) word else "$line $word"
        if (wide(longer, size, weight) <= width) {
            line = longer
            continue
        }
        if (line.isNotEmpty()) out += line
        val parts = if (wide(word, size, weight) <= width) listOf(word) else pieces(word, width, size, weight)
        out += parts.dropLast(1)
        line = parts.last()
        if (out.size >= max) break
    }
    if (line.isNotEmpty()) out += line
    if (out.size <= max) return out
    var last = out[max - 1]
    while (last.isNotEmpty() && wide("$last…", size, weight) > width) {
        last = TextFit.cut(last, last.length - 1)
    }
    return out.take(max - 1) + "$last…"
}

/**
 * The largest size of a title at which it is whole in [max] lines, else the largest at which no
 * word is broken, else the smallest.
 */
private fun FaceBox.titleSize(title: String, width: Dp, from: TextUnit, max: Int): TextUnit {
    val sizes = listOf(18, 16, 15, 14, 13, 12, 11, 10).map { it.sp }.filter { it.value <= from.value }
    return sizes.firstOrNull { (wrap(title, width, it, 700)?.size ?: Int.MAX_VALUE) <= max }
        ?: sizes.firstOrNull { wrap(title, width, it, 700) != null }
        ?: sizes.last()
}

@Composable
internal fun NotesFace(data: NotesData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val taps = Taps(
        edit = key?.let { WidgetActions.dialog(context, FEATURE, it, data.id) },
        new = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        previous = actionRunCallback<StepNote>(actionParametersOf(StepNote.BY to -1)),
        next = actionRunCallback<StepNote>(actionParametersOf(StepNote.BY to 1)),
        tick = { row ->
            actionRunCallback<TickNote>(
                actionParametersOf(
                    TickNote.NOTE to data.id, TickNote.LINE to row.line, TickNote.MARK to row.mark, TickNote.ON to !row.checked,
                ),
            )
        },
    )
    if (data.total == 0) {
        States.Empty(
            box, theme, UmIcons.StickyFill, context.getString(R.string.w_notes_empty),
            context.getString(R.string.w_notes_empty_line), context.getString(R.string.w_notes_new), taps.new,
        )
        return
    }
    val number = context.getString(R.string.w_notes_number, data.index + 1)
    val title = data.title.ifEmpty { number }
    val count = context.getString(R.string.w_notes_count, data.index + 1, data.total)
    val said = context.getString(R.string.w_notes_edit, title) + ", " + count
    when {
        box.h < 56.dp || box.w < 72.dp -> WidgetCard(theme, box, taps.edit, said, alignment = Alignment.Center) {
            Icon(theme, UmIcons.StickyFill, 20.dp, Token.Ink3)
        }
        box.shape == Shape.Tile -> Tile(data, title, count, said, box, theme, taps)
        box.shape == Shape.Strip -> WidgetCard(theme, box) { Strip(data, title, count, said, box, theme, taps) }
        else -> WidgetCard(theme, box) { Page(data, title, count, said, box, theme, taps) }
    }
}

/** The title and "n of N" in the middle, as the small card of the extension. */
@Composable
private fun Tile(data: NotesData, title: String, count: String, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val width = box.innerWidth
    fun most(size: TextUnit, room: Dp) = (room / box.tall(title, size)).toInt().coerceAtMost(3)
    val under = box.innerHeight - box.line(COUNT)
    val beside = box.titleSize(title, width, 14.sp, most(11.sp, under).coerceAtLeast(1))
    val counted = box.wide(count, COUNT, 500) <= width &&
        (box.wrap(title, width, beside, 700)?.size ?: Int.MAX_VALUE) <= most(beside, under)
    val room = if (counted) under else box.innerHeight
    val size = if (counted) beside else box.titleSize(title, width, 14.sp, most(11.sp, room))
    val lines = box.lines(title, width, size, 700, most(size, room))
    WidgetCard(theme, box, taps.edit, said, alignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            if (lines.isNotEmpty()) Words(lines.joinToString("\n"), size, theme, Token.Ink1, FontWeight.Bold, lines.size, TextAlign.Center)
            if (counted) Words(count, COUNT, theme, Token.Ink4, FontWeight.Medium, align = TextAlign.Center)
        }
    }
}

/** One low row: the title and "n of N", then as many buttons as leave the title its room. */
@Composable
private fun Strip(data: NotesData, title: String, count: String, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val height = box.innerHeight
    val tall = min(TARGET, height)
    val wide = min(TARGET, 44.dp)
    val least = 112.dp
    val step = box.innerWidth - wide * 2 - GAP >= least
    val add = box.innerWidth - wide * 3 - GAP >= least
    val taken = (if (step) wide * 2 + GAP else 0.dp) + (if (add) wide else 0.dp)
    val width = box.innerWidth - taken
    val size = box.titleSize(title, width, 15.sp, 1)
    val head = box.lines(title, width, size, 700, 1).firstOrNull().takeIf { box.tall(title, size) <= height }
    val counted = box.tall(title, size) + box.line(COUNT) <= height && box.wide(count, COUNT, 500) <= width
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Column(
            GlanceModifier.defaultWeight().height(height).target(taps.edit, said),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            head?.let { Words(it, size, theme, Token.Ink1, FontWeight.Bold) }
            if (counted) Words(count, COUNT, theme, Token.Ink4, FontWeight.Medium)
        }
        if (step) {
            Spacer(GlanceModifier.width(GAP))
            Step(data, false, wide, tall, theme, taps)
            Step(data, true, wide, tall, theme, taps)
        }
        if (add) New(theme, taps, context.getString(R.string.w_notes_new), wide, tall)
    }
}

/** The title, the text on ruled lines and the buttons at the foot. */
@Composable
private fun Page(data: NotesData, title: String, count: String, said: String, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val width = box.innerWidth
    val height = box.innerHeight
    val column = box.shape == Shape.Column
    val large = width >= 240.dp && height >= 240.dp
    val most = if (large) 18.sp else if (width >= 140.dp) 15.sp else 13.sp
    // Two lines on a tall card, and on a low one whose title does not fit in one.
    val wraps = height >= 180.dp || box.wrap(title, width, 12.sp, 700)?.size != 1
    val maxLines = if (wraps && box.tall(title, 12.sp) * 2 + TARGET + 4.dp <= height) 2 else 1
    val titleSize = box.titleSize(title, width, most, maxLines)
    val head = box.lines(title, width, titleSize, 700, maxLines)
    val headHeight = box.tall(title, titleSize) * head.size + 4.dp

    // The foot: previous, next and then new, as many as fit. A column has "n of N" under its title.
    val countWidth = box.wide(count, COUNT, 500) + 8.dp
    val counted = column && box.wide(count, COUNT, 500) <= width
    val countInFoot = !column && countWidth <= width - NARROW * 2
    val between = if (countInFoot) countWidth else 0.dp
    val add = !column && width - between >= NARROW * 3
    val buttons = if (add) 3 else 2
    val button = min(TARGET, (width - between) / buttons)
    val tallColumn = column && height >= 300.dp

    var free = height - headHeight - TARGET
    if (counted) free -= box.line(COUNT)
    if (tallColumn) free -= TARGET

    Column(GlanceModifier.fillMaxSize()) {
        Column(GlanceModifier.fillMaxWidth().height(headHeight).target(taps.edit, said)) {
            if (head.isNotEmpty()) Words(head.joinToString("\n"), titleSize, theme, Token.Ink1, FontWeight.Bold, head.size)
        }
        if (counted) Words(count, COUNT, theme, Token.Ink4, FontWeight.Medium)
        Box(GlanceModifier.fillMaxWidth().defaultWeight().target(taps.edit, said), contentAlignment = Alignment.TopStart) {
            if (data.hidden) {
                Hidden(free, width, box, theme)
            } else {
                Body(data.rows, free, width, if (large) 15.sp else 13.sp, box, theme, taps)
            }
        }
        if (column) {
            Row(GlanceModifier.fillMaxWidth()) {
                Step(data, false, width / 2, TARGET, theme, taps)
                Step(data, true, width / 2, TARGET, theme, taps)
            }
            if (tallColumn) New(theme, taps, context.getString(R.string.w_notes_new), width, TARGET)
        } else {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Step(data, false, button, TARGET, theme, taps)
                if (countInFoot) {
                    Box(GlanceModifier.width(countWidth), contentAlignment = Alignment.Center) {
                        Words(count, COUNT, theme, Token.Ink3, FontWeight.Medium)
                    }
                }
                Step(data, true, button, TARGET, theme, taps)
                if (add) {
                    Spacer(GlanceModifier.defaultWeight())
                    New(theme, taps, context.getString(R.string.w_notes_new), button, TARGET)
                }
            }
        }
    }
}

@Composable
private fun Hidden(free: Dp, width: Dp, box: FaceBox, theme: WidgetTheme) {
    val words = LocalContext.current.getString(R.string.w_notes_hidden)
    val named = box.wide(words, COUNT, 500) <= width && free >= 20.dp + box.line(COUNT)
    Column(
        GlanceModifier.fillMaxSize(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (free >= 20.dp) Icon(theme, UmIcons.EyeSlashFill, 20.dp, Token.Ink4)
        if (named) Words(words, COUNT, theme, Token.Ink4, FontWeight.Medium)
    }
}

/** One row of the note as it will be drawn. */
private class Block(val row: NoteRow?, val lines: List<String>, val size: TextUnit, val height: Dp)

/** Whole lines only, from the top. On paper the rest of the page is ruled too. */
@Composable
private fun Body(rows: List<NoteRow>, free: Dp, width: Dp, size: TextUnit, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    // A row to tap is 48 dp where the page has room for a few of them.
    val tap = if (free >= 144.dp) TARGET else if (free >= 64.dp) 32.dp else 0.dp
    val single = box.line(size) + 4.dp
    val blocks = mutableListOf<Block>()
    // Each row is rounded to whole pixels on the screen, which adds up over a page.
    var left = free - 4.dp
    for (row in rows) {
        val weight = if (row.kind == LineKind.Heading) 700 else 500
        // The font of code is wider than the one measured here.
        fun room(size: TextUnit) = (width - indent(row, width, size, box)) * if (row.kind == LineKind.Code) 0.75f else 1f
        // A smaller size before a word is broken.
        val own = listOf(size.value, 12f, 11f, 10f).filter { it <= size.value }.map { it.sp }
            .firstOrNull { box.wrap(row.text, room(it), it, weight) != null } ?: size
        val room = room(own)
        val line = box.tall(row.text, own)
        val most = ((left - 4.dp) / line).toInt()
        if (most < 1) break
        val lines = box.lines(row.text, room, own, weight, most.coerceAtMost(if (width < 120.dp) 2 else 8))
        var height = line * lines.size.coerceAtLeast(1) + 4.dp
        if (row.kind == LineKind.Check) height = max(height, tap)
        if (height > left) break
        blocks += Block(row, lines, own, height)
        left -= height
    }
    // Paper has the pen line and no tint for it.
    val ruled = theme.edge != null && theme.edgeTint == null
    if (ruled) {
        while (left >= single && blocks.size < 100) {
            blocks += Block(null, emptyList(), size, single)
            left -= single
        }
    }
    if (blocks.isEmpty()) return
    // A column holds 10 views at most.
    Column(GlanceModifier.fillMaxWidth()) {
        for (group in blocks.chunked(10)) {
            Column(GlanceModifier.fillMaxWidth()) {
                for (block in group) Line(block, width, ruled, box, theme, taps)
            }
        }
    }
}

private fun indent(row: NoteRow, width: Dp, size: TextUnit, box: FaceBox): Dp {
    val depth = if (width >= 120.dp) 12.dp * row.depth else 0.dp
    return depth + when (row.kind) {
        LineKind.Check -> BOX_SIDE + GAP
        LineKind.Bullet, LineKind.Quote -> 12.dp
        LineKind.Number -> box.wide(row.sign, size, 500) + 4.dp
        else -> 0.dp
    }
}

@Composable
private fun Line(block: Block, width: Dp, ruled: Boolean, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val row = block.row
    val context = LocalContext.current
    var outer = GlanceModifier.fillMaxWidth().height(block.height)
    if (row?.kind == LineKind.Check) {
        val name = context.getString(if (row.checked) R.string.w_notes_untick else R.string.w_notes_tick, row.text)
        outer = outer.target(taps.tick(row), name)
    }
    Column(outer) {
        Box(GlanceModifier.fillMaxWidth().defaultWeight(), contentAlignment = Alignment.CenterStart) {
            when {
                row == null -> Unit
                // Short and in the middle, so that it does not read as a line of the paper.
                row.kind == LineKind.Rule -> Box(GlanceModifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Box(GlanceModifier.width(width / 3).height(2.dp).background(theme.color(Token.Ink6))) {}
                }
                else -> Written(row, block.lines, width, block.size, box, theme)
            }
        }
        if (ruled) Box(GlanceModifier.fillMaxWidth().height(1.dp).background(theme.color(Token.Divider))) {}
    }
}

@Composable
private fun Written(row: NoteRow, lines: List<String>, width: Dp, size: TextUnit, box: FaceBox, theme: WidgetTheme) {
    val indent = indent(row, width, size, box)
    val depth = if (width >= 120.dp) 12.dp * row.depth else 0.dp
    Row(GlanceModifier.fillMaxWidth().padding(start = depth), verticalAlignment = Alignment.CenterVertically) {
        when (row.kind) {
            LineKind.Check -> {
                Box(GlanceModifier.size(BOX_SIDE), contentAlignment = Alignment.Center) {
                    Image(
                        ImageProvider(if (row.checked) R.drawable.w_note_box_on else R.drawable.w_note_box),
                        contentDescription = null,
                        modifier = GlanceModifier.fillMaxSize(),
                        colorFilter = ColorFilter.tint(theme.color(if (row.checked) Token.Accent else Token.Ink4)),
                    )
                    if (row.checked) Icon(theme, R.drawable.w_note_tick, 12.dp, Token.AccentFg)
                }
                Spacer(GlanceModifier.width(GAP))
            }
            LineKind.Bullet -> Box(GlanceModifier.width(indent - depth)) { Words("•", size, theme, Token.Ink3, FontWeight.Bold) }
            LineKind.Quote -> Box(GlanceModifier.width(indent - depth)) {
                Box(GlanceModifier.width(3.dp).height(box.line(size) * lines.size).cornerRadius(2.dp).background(theme.color(Token.Accent))) {}
            }
            LineKind.Number -> Box(GlanceModifier.width(indent - depth)) { Words(row.sign, size, theme, Token.Ink3, FontWeight.Medium) }
            else -> Unit
        }
        if (lines.isNotEmpty()) {
            Text(
                lines.joinToString("\n"),
                style = TextStyle(
                    color = theme.color(
                        when {
                            row.checked -> Token.Ink4
                            row.kind == LineKind.Quote -> Token.Ink3
                            else -> Token.Ink1
                        },
                    ),
                    fontSize = size,
                    fontWeight = if (row.kind == LineKind.Heading) FontWeight.Bold else FontWeight.Medium,
                    fontStyle = if (row.kind == LineKind.Quote) FontStyle.Italic else FontStyle.Normal,
                    textDecoration = if (row.checked) TextDecoration.LineThrough else TextDecoration.None,
                    fontFamily = if (row.kind == LineKind.Code) FontFamily.Monospace else null,
                ),
                maxLines = lines.size,
            )
        }
    }
}

/** Previous or next. At either end it is faint and no target. */
@Composable
private fun Step(data: NotesData, forward: Boolean, width: Dp, height: Dp, theme: WidgetTheme, taps: Taps) {
    val name = LocalContext.current.getString(if (forward) R.string.w_notes_next else R.string.w_notes_previous)
    val open = if (forward) data.index < data.total - 1 else data.index > 0
    var modifier = GlanceModifier.width(width).height(height)
    if (open) modifier = modifier.target(if (forward) taps.next else taps.previous, name)
    Box(modifier, contentAlignment = Alignment.Center) {
        Icon(
            theme,
            if (forward) UmIcons.ChevronRightIcon else UmIcons.ChevronLeftIcon,
            18.dp,
            if (open) Token.Ink2 else Token.Ink6,
        )
    }
}

@Composable
private fun New(theme: WidgetTheme, taps: Taps, name: String, width: Dp, height: Dp) {
    Box(GlanceModifier.width(width).height(height).target(taps.new, name), contentAlignment = Alignment.Center) {
        val face = min(min(width, height), 36.dp)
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
private fun Words(
    text: String,
    size: TextUnit,
    theme: WidgetTheme,
    color: Token,
    weight: FontWeight,
    lines: Int = 1,
    align: TextAlign = TextAlign.Start,
) = Text(
    text,
    style = TextStyle(color = theme.color(color), fontSize = size, fontWeight = weight, textAlign = align),
    maxLines = lines,
)
