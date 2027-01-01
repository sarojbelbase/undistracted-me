package me.undistracted.model.notes

import me.undistracted.sync.jsTrim

// The note line by line as it is stored, for an editor that styles the signs and never
// changes the text: lead + sign + text of all lines is the note again. The kinds are read
// as parseBlocks reads them.

enum class LineKind { Text, Heading, Quote, Bullet, Number, Check, Fence, Code, Rule }

/** [sign] is the markdown sign with the spaces after it, [lead] the spaces before it. */
data class NoteLine(val kind: LineKind, val lead: String, val sign: String, val text: String) {
    val source: String get() = lead + sign + text

    /** 1 to 6 for a heading, else 0. */
    val level: Int get() = if (kind == LineKind.Heading) sign.count { it == '#' } else 0

    val checked: Boolean get() = kind == LineKind.Check && ("[x]" in sign || "[X]" in sign)
}

private val OPEN_FENCE = Regex("^$SP*(`{3,})")
private val RULE = Regex("^(?:-{3,}|\\*{3,}|_{3,})$SP*$END")
private val HEADING = Regex("^#{1,6}$SP+")
private val QUOTE = Regex("^>$SP")
private val LIST = Regex("^($SP*+)((?:[-*+]|[0-9]{1,9}\\.)$SP+(\\[[ xX]\\]$SP+)?)")
private val BOX = Regex("^($SP*+)(\\[[ xX]?\\]$SP+)")

private fun line(source: String): NoteLine {
    if (RULE.containsMatchIn(source)) return NoteLine(LineKind.Rule, "", source, "")
    val start = HEADING.find(source)?.let { LineKind.Heading to it.value }
        ?: QUOTE.find(source)?.let { LineKind.Quote to it.value }
    if (start != null) return NoteLine(start.first, "", start.second, source.substring(start.second.length))
    val match = LIST.find(source) ?: BOX.find(source) ?: return NoteLine(LineKind.Text, "", "", source)
    val sign = match.groupValues[2]
    val kind = when {
        '[' in sign -> LineKind.Check
        sign[0] in '0'..'9' -> LineKind.Number
        else -> LineKind.Bullet
    }
    return NoteLine(kind, match.groupValues[1], sign, source.substring(match.value.length))
}

fun noteLines(note: String): List<NoteLine> {
    var fence: String? = null
    var column = 0
    return note.split("\n").map { source ->
        val open = fence
        val opens = if (open == null) OPEN_FENCE.find(source)?.groupValues?.get(1) else null
        val out = when {
            open != null -> {
                val closes = jsTrim(source) == open
                if (closes) fence = null
                NoteLine(if (closes) LineKind.Fence else LineKind.Code, "", if (closes) source else "", if (closes) "" else source)
            }
            opens != null -> {
                fence = opens
                NoteLine(LineKind.Fence, "", source, "")
            }
            // A line under the words of an item belongs to it, whatever it starts with.
            column > 0 && columnOf(source) == 0 && source.startsWith(" ".repeat(column)) ->
                NoteLine(LineKind.Text, source.substring(0, column), "", source.substring(column))
            else -> line(source)
        }
        val continues = column > 0 && out.kind == LineKind.Text && out.lead.length == column
        if (!continues) column = if (fence != null || out.kind == LineKind.Fence) 0 else columnOf(source)
        out
    }
}

fun writeLines(lines: List<NoteLine>): String = lines.joinToString("\n") { it.source }

/**
 * [note] with the box on line [line] (from 0) ticked or unticked. Only what stands in the
 * box changes. A line without a box gives the note as it was.
 */
fun toggleCheck(note: String, line: Int): String {
    val lines = noteLines(note)
    val target = lines.getOrNull(line)?.takeIf { it.kind == LineKind.Check } ?: return note
    var at = lines.take(line).sumOf { it.source.length + 1 }
    at += target.lead.length + target.sign.indexOf('[') + 1
    return when (note[at]) {
        ']' -> note.substring(0, at) + "x" + note.substring(at)
        ' ' -> note.replaceRange(at, at + 1, "x")
        else -> note.replaceRange(at, at + 1, " ")
    }
}
