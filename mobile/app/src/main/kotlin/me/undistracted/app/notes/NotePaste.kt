package me.undistracted.app.notes

import me.undistracted.model.notes.LineKind
import me.undistracted.model.notes.asText
import me.undistracted.model.notes.cleanAddress
import me.undistracted.model.notes.escapeWords
import me.undistracted.model.notes.noteLines
import me.undistracted.model.notes.tidy

// app/widgets/notes/editor/pasted.js and the reading of it: formatted text from another
// app as a note with its signs.

private class El(val tag: String, val attrs: Map<String, String> = emptyMap()) {
    val kids = ArrayList<Any>() // El or String
    val style get() = attrs["style"].orEmpty().lowercase().replace(" ", "")

    fun text(): String = kids.joinToString("") { if (it is El) if (it.tag == "br") "\n" else it.text() else it as String }
    fun find(match: (El) -> Boolean): El? = kids.filterIsInstance<El>().firstNotNullOfOrNull { if (match(it)) it else it.find(match) }
}

private val TOKEN = Regex("<!--[\\s\\S]*?-->|<![^>]*>|<\\?[^>]*>|</?[a-zA-Z][^>\"']*+(?:(?:\"[^\"]*\"|'[^']*')[^>\"']*+)*>|[^<]++|<")
private val ATTR = Regex("([^\\s=/]+)(?:\\s*=\\s*(\"[^\"]*\"|'[^']*'|[^\\s\"']+))?")
private val ENTITY = Regex("&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);")
private val NAMED = mapOf(
    "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to "\u00a0",
    "ndash" to "\u2013", "mdash" to "\u2014", "hellip" to "\u2026", "lsquo" to "\u2018", "rsquo" to "\u2019",
    "ldquo" to "\u201c", "rdquo" to "\u201d", "bull" to "\u2022", "middot" to "\u00b7", "copy" to "\u00a9",
)
private val VOID = setOf("br", "hr", "input", "img", "meta", "link", "col", "area", "base", "source", "wbr")
private val SKIP = setOf("head", "button", "script", "style", "svg", "noscript", "template", "title")
private val BLOCK = setOf(
    "p", "div", "ul", "ol", "li", "dl", "dt", "dd", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre",
    "section", "article", "figure", "figcaption", "table", "tr", "hr", "body", "html", "header", "footer", "main",
)

private fun decode(text: String) = ENTITY.replace(text) { m ->
    val name = m.groupValues[1]
    if (name[0] != '#') return@replace NAMED[name] ?: m.value
    val hex = name.length > 1 && name[1] in "xX"
    val code = name.substring(if (hex) 2 else 1).toIntOrNull(if (hex) 16 else 10)
    if (code != null && Character.isValidCodePoint(code)) String(Character.toChars(code)) else m.value
}

/** Elements deeper than this stay open in their parent, so reading the tree cannot overflow the stack. */
private const val MAX_DEPTH = 100

private fun tree(html: String): El {
    val root = El("body")
    val open = arrayListOf(root)
    fun close(tag: String, until: Set<String> = emptySet()) {
        val at = open.indexOfLast { it.tag == tag || it.tag in until }
        if (at > 0 && open[at].tag == tag) while (open.size > at) open.removeAt(open.lastIndex)
    }
    for (token in TOKEN.findAll(html)) {
        val t = token.value
        if (t.length < 2 || t[0] != '<') {
            open.last().kids += decode(t)
            continue
        }
        if (t[1] == '!' || t[1] == '?') continue
        val end = t[1] == '/'
        val body = t.substring(if (end) 2 else 1, t.length - 1).trimEnd('/')
        val tag = body.takeWhile { !it.isWhitespace() && it != '/' }.lowercase()
        if (end) {
            close(tag)
            continue
        }
        val attrs = ATTR.findAll(body.substring(tag.length)).associate {
            it.groupValues[1].lowercase() to decode(it.groupValues[2].removeSurrounding("\"").removeSurrounding("'"))
        }
        // An item or a paragraph that was never closed ends where the next one starts.
        if (tag == "li") close("li", setOf("ul", "ol"))
        if (tag == "p") close("p", setOf("div", "li", "td", "blockquote"))
        val el = El(tag, attrs)
        open.last().kids += el
        if (tag !in VOID && !t.endsWith("/>") && open.size < MAX_DEPTH) open += el
    }
    return root
}

private val SPACES = Regex("[ \\t\\r\\n\\u000C]++")
private val SIGNS = Regex("[*_`~]")
private val LEVEL = Regex("level([0-9])")
private val WORD_NUMBER = Regex("^\\s*\\(?[\\p{L}0-9]{1,4}[.)]")

private class Writer {
    val lines = ArrayList<String>()
    private val line = StringBuilder()

    fun add(text: String) {
        line.append(text)
    }

    /** Ends the line if something is on it. */
    fun flush() {
        if (line.isBlank()) {
            line.clear()
            return
        }
        lines += asText(line.toString().trimEnd().trimStart(' ')) { s -> noteLines(s).single().kind != LineKind.Text }
        line.clear()
    }

    fun take(): List<String> {
        flush()
        return lines
    }
}

private fun wrap(inner: String, sign: String): String {
    val words = inner.trim()
    if (words.isEmpty()) return inner
    val before = inner.substring(0, inner.indexOf(words))
    return before + sign + words + sign + inner.substring(before.length + words.length)
}

/** The signs an element puts around its words, the outer one first. */
private fun marks(el: El, linked: Boolean): List<String> {
    val style = el.style
    val weight = style.substringAfter("font-weight:", "").substringBefore(';')
    val bold = weight == "bold" || weight == "bolder" || (weight.toIntOrNull() ?: 0) >= 600 ||
        (el.tag in setOf("b", "strong") && weight != "normal" && weight != "400")
    return buildList {
        if (bold) add("**")
        if (el.tag in setOf("i", "em") || "font-style:italic" in style) add("*")
        if (!linked && (el.tag == "u" || el.tag == "ins" || "line:underline" in style || "decoration:underline" in style)) add("++")
        if (el.tag in setOf("s", "del", "strike") || "line-through" in style) add("~~")
        if (el.tag == "mark") add("==")
    }
}

private fun inline(el: El, linked: Boolean, keep: Boolean, on: Set<String>): String = el.kids.joinToString("") { kid ->
    if (kid is String) {
        val text = if (keep) kid else SPACES.replace(kid, " ")
        escapeWords(SIGNS.replace(text) { "\\" + it.value }, highlight = "==" in on, underline = "++" in on)
    } else {
        piece(kid as El, linked, keep, on)
    }
}

/** One element inside a line. */
private fun piece(el: El, linked: Boolean, keep: Boolean, on: Set<String>): String {
    if (el.tag in SKIP || (el.tag == "br" && "apple-interchange" in el.attrs["class"].orEmpty().lowercase())) return ""
    if (el.tag == "br") return "\n"
    if (el.tag == "input" || "mso-list:ignore" in el.style) return ""
    if (el.tag == "code") return wrap(el.text().replace("`", ""), "`")
    val pre = keep || "white-space:pre" in el.style
    if (el.tag == "a") {
        val href = el.attrs["href"].orEmpty().trim()
        val words = inline(el, true, pre, on)
        // A link to a page on that site leads nowhere here.
        val opens = href.startsWith("tel:", true) || (cleanAddress(href) == href && "://" in href) || href.startsWith("mailto:", true)
        if (!opens || words.isBlank()) return words
        val plain = el.text().trim()
        if (plain == href || plain == href.removeSuffix("/")) return href
        return "[${words.trim()}](${href.replace("(", "%28").replace(")", "%29")})"
    }
    val new = marks(el, linked).filter { it !in on }
    var out = inline(el, linked, pre, on + new)
    for (sign in new.asReversed()) out = out.split('\n').joinToString("\n") { wrap(it, sign) }
    return out
}

private fun blocks(el: El, out: Writer, on: Set<String> = emptySet()) {
    for (kid in el.kids) {
        if (kid is String) {
            // A line of nothing but spaces is dropped when it ends.
            out.add(inline(El("span").also { it.kids += kid }, false, false, on))
            continue
        }
        kid as El
        when {
            kid.tag in SKIP -> Unit
            kid.tag == "pre" -> {
                out.flush()
                val code = (kid.find { it.tag == "code" } ?: kid).text().trimEnd('\n').trimStart('\n')
                out.lines += listOf("```") + code.split('\n') + "```"
            }
            kid.tag == "ul" || kid.tag == "ol" -> {
                out.flush()
                list(kid, out, "")
            }
            kid.tag == "blockquote" -> {
                out.flush()
                val inner = Writer().also { blocks(kid, it, on) }.take()
                out.lines += inner.map { "> $it" }
            }
            kid.tag == "table" -> {
                out.flush()
                rows(kid, out)
            }
            kid.tag == "hr" -> {
                out.flush()
                out.lines += "---"
            }
            kid.tag.length == 2 && kid.tag[0] == 'h' && kid.tag[1] in '1'..'6' -> {
                out.flush()
                val words = inline(kid, false, false, on + "**").replace('\n', ' ').trim()
                if (words.isNotEmpty()) out.lines += "#".repeat(kid.tag[1] - '0') + " " + words
            }
            "mso-list:" in kid.style || "msolistparagraph" in kid.attrs["class"].orEmpty().lowercase() -> {
                out.flush()
                // Word writes a list as paragraphs with a typed dot. The level stands in the style.
                val mark = kid.find { "mso-list:ignore" in it.style }?.text().orEmpty()
                val depth = LEVEL.find(kid.style)?.groupValues?.get(1)?.toInt() ?: 1
                val sign = if (WORD_NUMBER.containsMatchIn(mark)) "1. " else "- "
                out.lines += "  ".repeat((depth - 1).coerceAtLeast(0)) + sign + inline(kid, false, false, on).trim()
            }
            kid.tag in BLOCK -> {
                out.flush()
                val before = out.lines.size
                val new = marks(kid, false).filter { it !in on }
                blocks(kid, out, on + new)
                out.flush()
                // A break or a hard space holds a line open. Without one it has no height.
                if (out.lines.size == before && (kid.find { it.tag == "br" } != null || '\u00a0' in kid.text())) out.lines += ""
            }
            kid.tag == "br" -> out.flush()
            kid.find { it.tag in BLOCK } != null -> blocks(kid, out, on)
            else -> {
                val parts = piece(kid, false, false, on).split('\n')
                parts.forEachIndexed { i, part ->
                    if (i > 0) out.flush()
                    out.add(part)
                }
            }
        }
    }
}

private fun list(el: El, out: Writer, lead: String) {
    var number = el.attrs["start"]?.toIntOrNull() ?: 1
    for (item in el.kids.filterIsInstance<El>()) {
        if (item.tag == "ul" || item.tag == "ol") {
            list(item, out, "$lead  ")
            continue
        }
        if (item.tag != "li") continue
        val box = item.find { it.tag == "input" && it.attrs["type"] == "checkbox" }
        val ticked = item.attrs["aria-checked"]?.let { it == "true" } ?: box?.let { "checked" in it.attrs }
        val sign = when {
            ticked != null -> if (ticked) "- [x] " else "- [ ] "
            el.tag == "ol" -> "${number++}. "
            else -> "- "
        }
        val words = El(item.tag, item.attrs).also { own -> own.kids.addAll(item.kids.filterNot { it is El && (it.tag == "ul" || it.tag == "ol" || it.tag == "pre") }) }
        val inner = Writer().also { blocks(words, it) }.take().filter { it.isNotBlank() }
        val under = lead + " ".repeat(if (sign.first().isDigit()) sign.length else 2)
        out.lines += lead + sign + inner.firstOrNull().orEmpty()
        out.lines += inner.drop(1).map { under + it }
        for (kid in item.kids.filterIsInstance<El>()) {
            if (kid.tag == "ul" || kid.tag == "ol") list(kid, out, under)
            // Code is a block of its own, so the list stops for it and goes on under it.
            if (kid.tag == "pre") blocks(El("div").also { it.kids += kid }, out)
        }
    }
}

/** A row is a line and a cell ends with a tab, like in plain text from a sheet. */
private fun rows(table: El, out: Writer) {
    for (kid in table.kids.filterIsInstance<El>()) {
        if (kid.tag != "tr") {
            rows(kid, out)
            continue
        }
        val cells = kid.kids.filterIsInstance<El>().filter { it.tag == "td" || it.tag == "th" }
        out.lines += cells.joinToString("\t") { SPACES.replace(inline(it, false, false, emptySet()).replace('\n', ' '), " ").trim() }
    }
}

/** The note for a piece of HTML, "" when there is nothing in it. */
internal fun htmlToNote(html: String): String {
    val out = Writer()
    blocks(tree(html), out)
    return tidy(out.take().joinToString("\n")).trim('\n')
}
