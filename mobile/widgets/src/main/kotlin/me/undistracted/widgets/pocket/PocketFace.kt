package me.undistracted.widgets.pocket

import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.glance.appwidget.action.actionStartActivity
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

// Parts by rank: the newest save, how many there are, the add button, more saves.

private const val FEATURE = "pocket"
private val TARGET = 48.dp
private val GAP = 8.dp
private val TITLE = 13.sp
private val DETAIL = 11.sp

private class Taps(val open: Action?, val add: Action?, val row: (PocketRow) -> Action?)

/**
 * [text] as at most [max] lines no wider than [width], the last one ending in "…" when there is
 * more. A word wider than a line, as an address, is broken by letters. Each line is drawn alone,
 * so the system never cuts one.
 */
private fun FaceBox.lines(text: String, width: Dp, size: TextUnit, weight: Int, max: Int): List<String> {
    if (max <= 0) return emptyList()
    fun fits(line: String) = TextFit.width(line, size, weight, fontScale) <= width
    val out = mutableListOf<String>()
    var rest = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
    while (rest.isNotEmpty() && out.size < max) {
        if (fits(rest)) {
            out += rest
            break
        }
        val last = out.size == max - 1
        fun shown(line: String) = if (last) "$line…" else line
        var length = rest.length - 1
        var line = ""
        while (length > 0) {
            val cut = TextFit.cut(rest, length)
            if (cut.isEmpty()) break
            if (fits(shown(cut))) {
                line = cut
                break
            }
            length = cut.length - 1
        }
        if (line.isEmpty()) break
        // A word goes to the next line before it is broken.
        if (rest[line.length] != ' ' && ' ' in line) line = line.substringBeforeLast(' ')
        out += shown(line)
        rest = rest.substring(line.length).trimStart()
    }
    return out
}

private fun FaceBox.line(text: String, width: Dp, sizes: List<TextUnit>, weight: Int): Pair<String, TextUnit>? =
    sizes.firstOrNull { TextFit.width(text, it, weight, fontScale) <= width }?.let { text to it }

/** Devanagari stands taller than the line of Latin letters. */
private fun FaceBox.tall(text: String, size: TextUnit): Dp =
    if (text.any { it.code in 0x0900..0x097F }) line(size) * 1.2f else line(size)

private fun kindIcon(kind: String): Int = when (kind) {
    "link" -> UmIcons.Link45deg
    "code" -> UmIcons.CodeSlash
    "paragraph" -> UmIcons.TextLeft
    else -> UmIcons.Quote
}

private fun kindName(context: Context, kind: String): String = context.getString(
    when (kind) {
        "link" -> R.string.w_pocket_link
        "code" -> R.string.w_pocket_code
        "paragraph" -> R.string.w_pocket_paragraph
        else -> R.string.w_pocket_sentence
    },
)

private fun browse(url: String): Action = actionStartActivity(
    Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .addCategory(Intent.CATEGORY_BROWSABLE)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
)

@Composable
internal fun PocketFace(data: PocketData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val open = key?.let { WidgetActions.open(context, FEATURE, it) }
    val taps = Taps(
        open = open,
        add = key?.let { WidgetActions.dialog(context, FEATURE, it) },
        // Only an http or https address leaves the app.
        row = { row -> row.url?.let(::browse) ?: open },
    )
    val newest = data.rows.firstOrNull()
    if (data.total == 0 || (newest == null && !data.hidden)) {
        States.Empty(
            box, theme, UmIcons.PocketIcon, context.getString(R.string.w_pocket_empty),
            context.getString(R.string.w_pocket_empty_line), context.getString(R.string.w_pocket_add), taps.add,
        )
        return
    }
    // Too low or narrow for words: the count, and the card is the tap.
    if (box.h < 56.dp || box.w < 72.dp) {
        val said = "${context.resources.getQuantityString(R.plurals.w_pocket_count, data.total, data.total)}. " +
            context.getString(R.string.w_pocket_open)
        WidgetCard(theme, box, taps.open, said, alignment = Alignment.Center) {
            val sizes = listOf(24.sp, 18.sp, 14.sp, 12.sp).filter { box.line(it) <= box.innerHeight }
            val figure = box.line("${data.total}", box.innerWidth, sizes, 700)
            if (figure != null) {
                Words(figure.first, figure.second, theme.color(Token.Ink1), FontWeight.Bold)
            } else {
                Icon(theme, UmIcons.PocketIcon, 20.dp, Token.Ink3)
            }
        }
        return
    }
    WidgetCard(theme, box) {
        when {
            newest == null -> Hidden(data, box, theme, taps)
            box.shape == Shape.Tile -> Tile(data, newest, box, theme, taps)
            box.shape == Shape.Strip -> Strip(data, newest, box, theme, taps)
            else -> Rows(data, box, theme, taps)
        }
    }
}

/** No words of any save: how many there are and the add button. */
@Composable
private fun Hidden(data: PocketData, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val counted = context.resources.getQuantityString(R.plurals.w_pocket_count, data.total, data.total)
    val hidden = context.getString(R.string.w_pocket_hidden)
    val beside = box.innerHeight < TARGET + box.line(DETAIL)
    val button = min(TARGET, box.innerHeight)
    val width = box.innerWidth - if (beside) button + GAP else 0.dp
    val room = box.innerHeight - if (beside) 0.dp else TARGET
    val count = box.line(counted, width, listOf(16.sp, 14.sp, 12.sp, DETAIL, 10.sp), 700)
        ?.takeIf { box.line(it.second) <= room }
    val line = box.line(hidden, width, listOf(DETAIL, 10.sp), 500)
        ?.takeIf { (count?.let { c -> box.line(c.second) } ?: 0.dp) + box.line(it.second) <= room }
    val said = "$counted. $hidden. ${context.getString(R.string.w_pocket_open)}"
    val words: @Composable () -> Unit = {
        count?.let { Words(it.first, it.second, theme.color(Token.Ink1), FontWeight.Bold) }
        line?.let { Words(it.first, it.second, theme.color(Token.Ink3), FontWeight.Medium) }
    }
    if (beside) {
        Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
            Column(
                GlanceModifier.defaultWeight().fillMaxHeight().target(taps.open, said),
                verticalAlignment = Alignment.CenterVertically,
            ) { words() }
            Spacer(GlanceModifier.width(GAP))
            Add(theme, taps, button)
        }
    } else {
        Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(
                GlanceModifier.fillMaxWidth().defaultWeight().target(taps.open, said),
                verticalAlignment = Alignment.CenterVertically,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) { words() }
            Add(theme, taps, TARGET)
        }
    }
}

@Composable
private fun Tile(data: PocketData, newest: PocketRow, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val add = box.innerHeight - TARGET >= box.tall(newest.text, 12.sp)
    val room = box.innerHeight - if (add) TARGET else 0.dp
    val of = context.resources.getQuantityString(R.plurals.w_pocket_of, data.total, data.total)
    val count = box.line(of, box.innerWidth, listOf(DETAIL, 10.sp), 500)
        ?.takeIf { room - box.line(it.second) >= box.tall(newest.text, 12.sp) }
    val free = room - (count?.let { box.line(it.second) } ?: 0.dp)
    val text = box.lines(newest.text, box.innerWidth, 12.sp, 700, (free / box.tall(newest.text, 12.sp)).toInt().coerceAtMost(3))
    Column(GlanceModifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(
            GlanceModifier.fillMaxWidth().defaultWeight().target(taps.row(newest), "${newest.text.take(100)}, $of"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            text.forEach { Words(it, 12.sp, theme.color(Token.Ink1), FontWeight.Bold, TextAlign.Center) }
            count?.let { Words(it.first, it.second, theme.color(Token.Ink3), FontWeight.Medium) }
        }
        if (add) Add(theme, taps, TARGET)
    }
}

@Composable
private fun Strip(data: PocketData, newest: PocketRow, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val height = box.innerHeight
    val button = min(TARGET, height)
    val width = box.innerWidth - button - GAP
    val of = context.resources.getQuantityString(R.plurals.w_pocket_of, data.total, data.total)
    val one = box.tall(newest.text, TITLE)
    val count = box.line(of, width, listOf(DETAIL, 10.sp), 500)?.takeIf { one + box.line(it.second) <= height }
    val free = height - (count?.let { box.line(it.second) } ?: 0.dp)
    val text = box.lines(newest.text, width, TITLE, 700, (free / one).toInt().coerceIn(1, 2))
    Row(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        Column(
            GlanceModifier.defaultWeight().fillMaxHeight().target(taps.row(newest), "${newest.text.take(100)}, $of"),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            text.forEach { Words(it, TITLE, theme.color(Token.Ink1), FontWeight.Bold) }
            count?.let { Words(it.first, it.second, theme.color(Token.Ink3), FontWeight.Medium) }
        }
        Spacer(GlanceModifier.width(GAP))
        Add(theme, taps, button)
    }
}

/** A head with the count and the button, and whole rows of saves under it. */
@Composable
private fun Rows(data: PocketData, box: FaceBox, theme: WidgetTheme, taps: Taps) {
    val context = LocalContext.current
    val width = box.innerWidth
    val counted = context.resources.getQuantityString(R.plurals.w_pocket_count, data.total, data.total)
    val room = width - TARGET - GAP
    val name = context.getString(R.string.w_pocket_name)
    // "Pocket" and the count beside it, else the count alone.
    val title = box.line(name, room, listOf(16.sp, 14.sp), 700)
    val nameWidth = title?.let { TextFit.width(it.first, it.second, 700, box.fontScale) + GAP } ?: 0.dp
    val beside = box.line(counted, room - nameWidth, listOf(DETAIL, 10.sp), 500)
    val alone = box.line("${data.total}", room, listOf(16.sp, 14.sp), 700)

    // Room for the tallest script there is among them.
    val tallest = data.rows.maxOf { box.tall(it.text, TITLE) }
    val two = max(TARGET, tallest + box.line(DETAIL) + 4.dp)
    val one = max(box.line(TITLE) + 8.dp, 28.dp)
    val free = box.innerHeight - TARGET - 4.dp
    var rowHeight = two
    var count = box.rows(two, free)
    if (count == 0 && free >= one) {
        rowHeight = one
        count = 1
    }
    count = count.coerceAtMost(data.rows.size)
    // Rows share what is left over, unless there are too few of them to fill it.
    val fill = count > 0 && free - rowHeight * count < rowHeight
    // One save alone has all the room for its words.
    if (count == 1) rowHeight = free

    Column(GlanceModifier.fillMaxSize()) {
        Row(GlanceModifier.fillMaxWidth().height(TARGET), verticalAlignment = Alignment.CenterVertically) {
            Row(
                GlanceModifier.defaultWeight().fillMaxHeight().target(taps.open, "$counted. ${context.getString(R.string.w_pocket_open)}"),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (title != null && beside != null) {
                    Words(title.first, title.second, theme.color(Token.Ink1), FontWeight.Bold)
                    Spacer(GlanceModifier.width(GAP))
                    Words(beside.first, beside.second, theme.color(Token.Ink3), FontWeight.Medium)
                } else if (title != null) {
                    Words(title.first, title.second, theme.color(Token.Ink1), FontWeight.Bold)
                } else if (alone != null) {
                    Words(alone.first, alone.second, theme.color(Token.Ink1), FontWeight.Bold)
                }
            }
            Add(theme, taps, TARGET)
        }
        if (count > 0) {
            Spacer(GlanceModifier.height(4.dp))
            // A column holds 10 views at most.
            for (group in data.rows.take(count).chunked(10)) {
                Column(if (fill) GlanceModifier.fillMaxWidth().defaultWeight() else GlanceModifier.fillMaxWidth()) {
                    for (row in group) {
                        val modifier = GlanceModifier.fillMaxWidth().target(taps.row(row), row.text.take(100))
                        Line(row, rowHeight, width, box, theme, if (fill) modifier.defaultWeight() else modifier.height(rowHeight))
                    }
                }
            }
        }
    }
}

@Composable
private fun Line(row: PocketRow, height: Dp, width: Dp, box: FaceBox, theme: WidgetTheme, modifier: GlanceModifier) {
    val context = LocalContext.current
    val icon = width >= 140.dp
    val room = width - if (icon) 24.dp else 0.dp
    val meta = row.host.ifEmpty { kindName(context, row.kind) }
    val two = height >= box.tall(row.text, TITLE) + box.line(DETAIL)
    // A narrow card gives its second line to the text, which it would cut otherwise.
    val detail = if (two && icon) box.lines(meta, room, DETAIL, 500, 1).firstOrNull() else null
    val left = height - (detail?.let { box.line(DETAIL) } ?: 0.dp)
    val wrap = (left / box.tall(row.text, TITLE)).toInt().coerceIn(1, if (height > 80.dp || detail == null) 3 else 1)
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        if (icon) {
            Icon(theme, kindIcon(row.kind), 14.dp, Token.Ink4)
            Spacer(GlanceModifier.width(10.dp))
        }
        Column(GlanceModifier.defaultWeight()) {
            box.lines(row.text, room, TITLE, 500, wrap).forEach { Words(it, TITLE, theme.color(Token.Ink2), FontWeight.Medium) }
            detail?.let { Words(it, DETAIL, theme.color(Token.Ink4), FontWeight.Medium) }
        }
    }
}

/** A target of [size] with the button drawn inside it. */
@Composable
private fun Add(theme: WidgetTheme, taps: Taps, size: Dp) {
    val name = LocalContext.current.getString(R.string.w_pocket_add)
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
private fun Words(
    text: String,
    size: TextUnit,
    color: ColorProvider,
    weight: FontWeight,
    align: TextAlign = TextAlign.Start,
) = Text(text, style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = align), maxLines = 1)
