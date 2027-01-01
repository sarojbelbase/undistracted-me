package me.undistracted.model.notes

import me.undistracted.sync.jsTrim

// parseBlocks and renderInline of app/components/notes/NotePreview.jsx: a note as it is shown.

enum class Style { Bold, Italic, Strike, Highlight, Underline }

/** A piece of one line. */
sealed interface Inline {
    data class Words(val text: String) : Inline

    /** A line break inside a list item. */
    data object Break : Inline

    /** A web address typed as it is. */
    data class Web(val text: String, val url: String) : Inline

    data class Code(val text: String) : Inline

    /** `[words](address)`. The preview shows the words and opens nothing. */
    data class Link(val children: List<Inline>) : Inline

    data class Styled(val style: Style, val children: List<Inline>) : Inline
}

enum class ListKind { Bullet, Number, Check }

/** [start] is the number of a numbered item, else 1. */
data class ListItem(val kind: ListKind, val depth: Int, val start: Int, val checked: Boolean, val text: String)

sealed interface Block {
    data class Code(val text: String) : Block

    data object Rule : Block

    data class Heading(val level: Int, val text: String) : Block

    data class Quote(val lines: List<String>) : Block

    data class Items(val kind: ListKind, val items: List<ListItem>) : Block

    data class Paragraph(val text: String) : Block
}

private const val LETTER = "[\\p{L}\\p{M}\\p{N}]"

private val STYLES = listOf(
    "**" to Style.Bold,
    "__" to Style.Bold,
    "~~" to Style.Strike,
    "==" to Style.Highlight,
    "++" to Style.Underline,
    "*" to Style.Italic,
    "_" to Style.Italic,
)

// Code, a link, then the signs, each with a group of its own: a lookbehind cannot ask for
// the sign that an earlier group found. No sign opens between a letter and a bracket or
// closes between a bracket and a letter.
private val INLINE = Regex(
    buildList {
        add("(?<!\\\\)(`+)(?!`)(.*?[^`])\\1(?!`)")
        add("(?<!\\\\)\\[((?:[^\\]\\\\]++|\\\\$ANY)++)\\]\\((?:(?:(?![)\\\\])$NOT_SP)++|\\\\$ANY)++\\)")
        for ((sign, _) in STYLES) {
            val c = "\\${sign[0]}"
            val s = c.repeat(sign.length)
            val opens = "(?=$NOT_SP)(?:(?=$LETTER)|(?<!$LETTER$s))"
            val closes = "(?<!\\\\)$s(?:(?<=$LETTER$s)|(?!$LETTER))"
            add(
                if (sign.length == 2) {
                    "(?<!\\\\)$s(?<!$c{3})(?!$c*+(?:$SP|$END))$opens($c.*?$c|.*?$NOT_SP)$closes"
                } else {
                    val start = if (sign == "*") "(?<!\\*)\\*(?!\\*)" else "(?<![\\p{L}\\p{N}_])_(?!_)"
                    "(?<!\\\\)$start$opens(.*?$NOT_SP)(?<!$s)$closes(?!$s)"
                },
            )
        }
    }.joinToString("|"),
    RegexOption.DOT_MATCHES_ALL,
)

private fun plain(text: String, out: MutableList<Inline>) {
    if (BREAK in text) {
        text.split(BREAK).forEachIndexed { i, line ->
            if (i > 0) out += Inline.Break
            if (line.isNotEmpty()) plain(line, out)
        }
        return
    }
    val words = plainText(text)
    var end = 0
    for (address in addressesIn(words)) {
        if (address.from > end) out += Inline.Words(words.substring(end, address.from))
        out += Inline.Web(address.text, address.url)
        end = address.to
    }
    if (end < words.length) out += Inline.Words(words.substring(end))
}

/** One line of markdown, as [readable] gives it, in pieces. */
fun renderInline(text: String): List<Inline> {
    val out = ArrayList<Inline>()
    var from = 0
    while (from < text.length) {
        // On the rest alone, as in the extension: a sign at its start has nothing before it.
        val rest = text.substring(from)
        val m = INLINE.find(rest) ?: break
        if (m.range.first > 0) plain(rest.substring(0, m.range.first), out)
        val code = m.groups[2]
        val label = m.groups[3]
        out += when {
            code != null -> Inline.Code(code.value)
            label != null -> Inline.Link(renderInline(label.value))
            else -> {
                val i = STYLES.indices.first { m.groups[4 + it] != null }
                Inline.Styled(STYLES[i].second, renderInline(m.groups[4 + i]!!.value))
            }
        }
        from += m.range.last + 1
    }
    if (from < text.length) plain(text.substring(from), out)
    return out
}

private val LIST_ITEM =
    Regex("^($SP*+)(?:([-*+])|([0-9]{1,9})\\.)$SP+(?:\\[([ xX])\\]$SP+)?(.*)$END", RegexOption.DOT_MATCHES_ALL)
private val CHECK_ITEM = Regex("^($SP*+)\\[([ xX])?\\]$SP+(.*)$END", RegexOption.DOT_MATCHES_ALL)
private val RULE = Regex("^(?:-{3,}|\\*{3,}|_{3,})$SP*$END")
private val HEADING = Regex("^(#{1,6})$SP+($ANY*)$END")
private val QUOTE = Regex("^>$SP")
private val OPEN_FENCE = Regex("^$SP*(`{3,})")

/**
 * [columns] is where the words of each open level start: an item that starts there or
 * further right is one level in. It changes with each item.
 */
private fun listItem(line: String, columns: MutableList<Int>): ListItem? {
    val li = LIST_ITEM.find(line)
    val box = if (li == null) CHECK_ITEM.find(line) ?: return null else null
    val space = (li ?: box!!).groupValues[1].replace("\t", "    ").length
    val depth = if (columns.isEmpty()) space / 4 else columns.indexOfLast { space >= it } + 1
    while (columns.size < depth) columns += (columns.size + 1) * 4
    while (columns.size > depth) columns.removeAt(columns.lastIndex)
    val number = li?.groups?.get(3)?.value
    columns += space + minOf(4, if (number != null) number.length + 2 else 2)
    val tick = if (li != null) li.groups[4]?.value else box!!.groups[2]?.value ?: " "
    val kind = when {
        tick != null -> ListKind.Check
        number != null -> ListKind.Number
        else -> ListKind.Bullet
    }
    return ListItem(
        kind,
        depth,
        number?.toInt() ?: 1,
        tick == "x" || tick == "X",
        li?.groupValues?.get(5) ?: box!!.groupValues[3],
    )
}

/** One line is one block. Only code, lists and quotes take several. */
fun parseBlocks(md: String?): List<Block> {
    if (md.isNullOrEmpty()) return emptyList()
    val lines = readable(md).split("\n")
    val blocks = ArrayList<Block>()
    val columns = ArrayList<Int>()
    // The block that takes more lines, filled in place.
    var quote: ArrayList<String>? = null
    var items: ArrayList<ListItem>? = null
    var i = 0
    while (i < lines.size) {
        val line = lines[i++]
        val openQuote = quote
        val openItems = items
        quote = null
        items = null
        val fence = OPEN_FENCE.find(line)?.groupValues?.get(1)
        if (fence != null) {
            var end = i
            while (end < lines.size && jsTrim(lines[end]) != fence) end++
            blocks += Block.Code(lines.subList(i, end).joinToString("\n").replace(BREAK, '\n'))
            i = end + 1
            continue
        }
        if (RULE.containsMatchIn(line)) {
            blocks += Block.Rule
            continue
        }
        val h = HEADING.find(line)
        if (h != null) {
            blocks += Block.Heading(h.groupValues[1].length, h.groupValues[2])
            continue
        }
        if (QUOTE.containsMatchIn(line)) {
            quote = openQuote ?: ArrayList<String>().also { blocks += Block.Quote(it) }
            quote.add(QUOTE.replaceFirst(line, ""))
            continue
        }
        if (openItems == null) columns.clear()
        val item = listItem(line, columns)
        if (item != null) {
            items = if (openItems != null && (item.depth > 0 || (blocks.last() as Block.Items).kind == item.kind)) {
                openItems
            } else {
                ArrayList<ListItem>().also { blocks += Block.Items(item.kind, it) }
            }
            items.add(item)
            continue
        }
        blocks += Block.Paragraph(line)
    }
    return blocks
}
