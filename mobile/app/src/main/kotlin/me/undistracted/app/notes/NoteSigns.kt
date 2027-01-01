package me.undistracted.app.notes

import me.undistracted.model.notes.LineKind
import me.undistracted.model.notes.NoteLine
import me.undistracted.model.notes.addressesIn
import me.undistracted.model.notes.noteLines

// What the editor does with the signs of a note. It never changes the text by itself:
// [styles] only says how a piece looks, the rest is what a key or a button asked for.

/** How a piece of the note looks. */
internal enum class Look { Sign, Marker, Title, H1, H2, H3, Bold, Italic, Underline, Strike, Highlight, Code, Quote, Done, Link }

internal data class Styled(val from: Int, val to: Int, val look: Look)

internal fun styles(note: String): List<Styled> {
    val out = ArrayList<Styled>()
    var at = 0
    noteLines(note).forEachIndexed { index, line ->
        val end = at + line.source.length
        val words = at + line.lead.length + line.sign.length
        fun add(from: Int, to: Int, look: Look) {
            if (to > from) out += Styled(from, to, look)
        }
        when (line.kind) {
            LineKind.Fence, LineKind.Rule -> add(at, end, Look.Sign)
            LineKind.Code -> add(at, end, Look.Code)
            else -> {
                when (line.kind) {
                    LineKind.Heading -> {
                        add(at, words, Look.Sign)
                        add(at, end, if (line.level == 1) Look.H1 else if (line.level == 2) Look.H2 else Look.H3)
                    }
                    LineKind.Quote -> {
                        add(at, words, Look.Sign)
                        add(words, end, Look.Quote)
                    }
                    LineKind.Bullet, LineKind.Number, LineKind.Check -> add(at, words, Look.Marker)
                    else -> Unit
                }
                if (line.checked) add(words, end, Look.Done)
                // The first line is the title.
                if (index == 0 && line.kind == LineKind.Text) add(at, end, Look.Title)
                inline(line.text, words, out)
            }
        }
        at = end + 1
    }
    return out
}

private val SIGN_LOOKS = mapOf(
    "*" to Look.Italic, "_" to Look.Italic, "**" to Look.Bold, "__" to Look.Bold,
    "~~" to Look.Strike, "==" to Look.Highlight, "++" to Look.Underline,
)
private val LINK = Regex("\\[([^\\[\\]\\n]++)]\\(([^()\\s]++)\\)")

/**
 * The signs inside one line, found in one pass: an editor asks at every key, and a pattern
 * that looks ahead for each opening sign takes seconds on a long line.
 */
private fun inline(text: String, offset: Int, out: MutableList<Styled>) {
    if (text.isEmpty()) return
    val taken = BooleanArray(text.length)
    fun add(from: Int, to: Int, look: Look) {
        out += Styled(offset + from, offset + to, look)
    }

    // Code first: no sign counts inside it.
    var i = text.indexOf('`')
    while (i >= 0) {
        val close = text.indexOf('`', i + 1)
        if (close < 0) break
        add(i, i + 1, Look.Sign)
        add(i + 1, close, Look.Code)
        add(close, close + 1, Look.Sign)
        taken.fill(true, i, close + 1)
        i = text.indexOf('`', close + 1)
    }
    if ('[' in text) {
        for (link in LINK.findAll(text)) {
            val label = link.groups[1]!!.range
            if (taken[link.range.first]) continue
            add(link.range.first, label.first, Look.Sign)
            add(label.first, label.last + 1, Look.Link)
            add(label.last + 1, link.range.last + 1, Look.Sign)
            taken.fill(true, label.last + 1, link.range.last + 1)
        }
    }
    if ("http" in text || "www." in text) {
        for (address in addressesIn(text)) {
            if (taken[address.from]) continue
            add(address.from, address.to, Look.Link)
            taken.fill(true, address.from, address.to)
        }
    }

    val open = HashMap<String, ArrayList<Int>>()
    var at = 0
    while (at < text.length) {
        val c = text[at]
        if (taken[at] || c !in "*_~=+") {
            at++
            continue
        }
        var end = at + 1
        while (end < text.length && text[end] == c && !taken[end]) end++
        val length = end - at
        val before = text.getOrNull(at - 1)
        val after = text.getOrNull(end)
        val opens = after != null && !after.isWhitespace() && !(c == '_' && before?.isLetterOrDigit() == true)
        val closes = before != null && !before.isWhitespace() && before != '\\' &&
            !(c == '_' && after?.isLetterOrDigit() == true)
        val signs = when {
            length == 3 && c in "*_" -> listOf("$c$c", "$c")
            length == 2 -> listOf("$c$c")
            length == 1 && c in "*_" -> listOf("$c")
            else -> emptyList()
        }
        var used = at
        for (sign in signs) {
            val waiting = open.getOrPut(sign) { ArrayList() }
            val start = if (closes) waiting.removeLastOrNull() else null
            if (start != null) {
                add(start, start + sign.length, Look.Sign)
                add(start + sign.length, used, SIGN_LOOKS.getValue(sign))
                add(used, used + sign.length, Look.Sign)
            } else if (opens && before != '\\') {
                waiting += used
            }
            used += sign.length
        }
        at = end
    }
}

/** A text and where the cursor is in it. */
internal data class Edited(val text: String, val from: Int, val to: Int = from)

private val LIST_KINDS = setOf(LineKind.Bullet, LineKind.Number, LineKind.Check, LineKind.Quote)
private val BOX = Regex("\\[[ xX]?]")

/**
 * [text] after Enter put a line break at [at]: a list goes on, and Enter on an empty item
 * ends it. `null` leaves the text as it is.
 */
internal fun continued(text: String, at: Int): Edited? {
    if (text.getOrNull(at) != '\n') return null
    val line = noteLines(text.substring(0, at)).last()
    if (line.kind !in LIST_KINDS) return null
    val start = at - line.source.length
    val rest = text.indexOf('\n', at + 1).let { if (it < 0) text.length else it }
    if (line.text.isBlank() && text.substring(at + 1, rest).isBlank()) {
        return Edited(text.removeRange(start, at + 1), start)
    }
    val sign = when (line.kind) {
        LineKind.Number -> "${line.sign.takeWhile { it.isDigit() }.toLong() + 1}. "
        LineKind.Check -> line.sign.replace(BOX, "[ ]")
        else -> line.sign
    }
    val added = line.lead + sign
    return Edited(text.substring(0, at + 1) + added + text.substring(at + 1), at + 1 + added.length)
}

/** The kinds of line a button makes, with the sign each writes. */
internal enum class Kind(val sign: String) { H1("# "), H2("## "), H3("### "), Bullet("- "), Number("1. "), Check("- [ ] "), Quote("> ") }

private fun NoteLine.isA(kind: Kind) = when (kind) {
    Kind.H1 -> level == 1
    Kind.H2 -> level == 2
    Kind.H3 -> level == 3
    Kind.Bullet -> this.kind == LineKind.Bullet
    Kind.Number -> this.kind == LineKind.Number
    Kind.Check -> this.kind == LineKind.Check
    Kind.Quote -> this.kind == LineKind.Quote
}

/** The numbers of the first and last line that the selection touches. */
private fun touched(text: String, from: Int, to: Int): IntRange {
    val first = text.substring(0, from).count { it == '\n' }
    // A selection that ends at the start of a line does not take that line.
    val last = if (to > from) text.substring(0, to - 1).count { it == '\n' } else first
    return first..maxOf(first, last)
}

/** Makes the selected lines [kind], or plain text again when all of them are. */
internal fun setKind(now: Edited, kind: Kind): Edited {
    val lines = noteLines(now.text)
    val range = touched(now.text, now.from, now.to)
    val open = range.filter { lines[it].kind != LineKind.Code && lines[it].kind != LineKind.Fence }
    if (open.isEmpty()) return now
    val off = open.all { lines[it].isA(kind) }
    var number = 0
    val out = lines.mapIndexed { i, line ->
        if (i !in open) {
            line.source
        } else if (off) {
            line.lead + line.text
        } else {
            val sign = if (kind == Kind.Number) "${++number}. " else kind.sign
            (if (kind.sign.startsWith("#") || kind == Kind.Quote) "" else line.lead) + sign + line.text
        }
    }
    val text = out.joinToString("\n")
    val start = out.take(range.first).sumOf { it.length + 1 }
    val end = out.take(range.last + 1).sumOf { it.length + 1 } - 1
    if (now.from != now.to) return Edited(text, start, end)
    // The cursor stays beside the same words.
    val grown = out[range.first].length - lines[range.first].source.length
    return Edited(text, (now.from + grown).coerceIn(start, end))
}

private fun runBefore(text: String, at: Int, c: Char): Int {
    var n = 0
    while (at - n - 1 >= 0 && text[at - n - 1] == c) n++
    return n
}

private fun runAfter(text: String, at: Int, c: Char): Int {
    var n = 0
    while (at + n < text.length && text[at + n] == c) n++
    return n
}

/** True when a run of [n] signs holds the mark: `**bold**` holds no `*` of its own. */
private fun holds(n: Int, sign: String) = if (sign == "*") n == 1 || n == 3 else n >= sign.length

/** Puts [sign] around the selected words or takes it away. Signs never cross a line. */
internal fun toggleMark(now: Edited, sign: String): Edited {
    var (text, from, to) = now
    val c = sign[0]
    if (from == to) {
        while (from > 0 && text[from - 1].isLetterOrDigit()) from--
        while (to < text.length && text[to].isLetterOrDigit()) to++
        if (from == to) return Edited(text.substring(0, from) + sign + sign + text.substring(from), from + sign.length)
    }
    val lines = noteLines(text)
    val range = touched(text, from, to)
    var start = 0
    val pieces = ArrayList<IntRange>()
    lines.forEachIndexed { i, line ->
        if (i in range) {
            var a = maxOf(from, start + line.lead.length + line.sign.length)
            var b = minOf(to, start + line.source.length)
            while (a < b && (text[a].isWhitespace() || text[a] == c)) a++
            while (b > a && (text[b - 1].isWhitespace() || text[b - 1] == c)) b--
            if (a < b) pieces += a until b
        }
        start += line.source.length + 1
    }
    if (pieces.isEmpty()) return now
    val off = pieces.all { holds(runBefore(text, it.first, c), sign) && holds(runAfter(text, it.last + 1, c), sign) }
    val change = if (off) -sign.length else sign.length
    val out = StringBuilder(text)
    for (piece in pieces.asReversed()) {
        if (off) {
            out.delete(piece.last + 1, piece.last + 1 + sign.length)
            out.delete(piece.first - sign.length, piece.first)
        } else {
            out.insert(piece.last + 1, sign)
            out.insert(piece.first, sign)
        }
    }
    val first = pieces.first().first + change
    val last = pieces.last().last + 1 + change + 2 * change * (pieces.size - 1)
    return Edited(out.toString(), first, last)
}

private const val FENCE = "```"

/** Code of a few words, or a block of code for several lines or an empty one. */
internal fun toggleCode(now: Edited): Edited {
    val (text, from, to) = now
    val lines = noteLines(text)
    val range = touched(text, from, to)
    val source = lines.map { it.source }.toMutableList()
    fun at(line: Int) = source.take(line).sumOf { it.length + 1 }
    if (lines[range.first].kind == LineKind.Code) {
        var open = range.first
        while (lines[open].kind != LineKind.Fence) open--
        var close = range.first
        while (close < lines.size && lines[close].kind != LineKind.Fence) close++
        if (close < lines.size) source.removeAt(close)
        source.removeAt(open)
        val cursor = (from - lines[open].source.length - 1).coerceAtLeast(0)
        return Edited(source.joinToString("\n"), cursor.coerceAtMost(source.joinToString("\n").length))
    }
    if (range.first == range.last && source[range.first].isNotBlank()) return toggleMark(now, "`")
    source.add(range.last + 1, FENCE)
    source.add(range.first, FENCE)
    val start = at(range.first + 1)
    return Edited(source.joinToString("\n"), if (from == to) start else start, if (from == to) start else at(range.last + 2) - 1)
}

/** `[words](address)` in place of the selection. */
internal fun addLink(now: Edited, url: String, words: String): Edited {
    val label = words.replace('\n', ' ').replace("[", "\\[").replace("]", "\\]")
    val link = if (label.isBlank()) url else "[$label](${url.replace("(", "%28").replace(")", "%29")})"
    return Edited(now.text.substring(0, now.from) + link + now.text.substring(now.to), now.from + link.length)
}
