package me.undistracted.model.notes

import me.undistracted.sync.jsTrim

// app/widgets/notes/editor/signs.js: which ** == ++ mark words and which are text.

/** Stands for a line break inside a list item while the item is one line. */
const val BREAK = '\u1680'

/** Between a number and its dot, so a markdown reader leaves them alone. */
const val HOLD = '\u0001'

private const val SIGNS = "*_~`=+"

/** In place of a code span, a link's address and a typed web address: kept as they are. */
private const val KEPT = '\u0000'

private fun isSpace(c: Char?) = c == null || isJsSpace(c)

private fun isLetter(c: Char?) = c != null && c.category.code[0] in "LMN"

private fun isPunct(c: Char?) = !isSpace(c) && !isLetter(c)

private val CODE_SPAN = Regex("(`+)(?!`)[^\\n]*?[^`]\\1(?!`)")
private val LINK_TARGET = Regex("\\]\\((?:[^\\\\)]++|\\\\$ANY)*+\\)")
private val ADDRESS_START = Regex("^(?:https?:|www\\.)", RegexOption.IGNORE_CASE)
private val SIGN_BEFORE = Regex("(?:\\*{1,3}|_{1,2}|~~|==|\\+\\+)$END")
private val SIGNS_AT_END = Regex("(?:\\\\?[=+*_~]|\\\\)++$END")
private val SIGNS_AT_START = Regex("^(?:\\\\?[*_~=+])++")

private class Ch(
    val ch: Char,
    var raw: String,
    val address: String? = null,
    /** Had a backslash before it. */
    var soft: Boolean = false,
    /** Backslashes typed right before a sign. */
    val bound: Boolean = false,
    val typed: Boolean = false,
)

private fun List<Ch>.raw() = joinToString("") { it.raw }

/** A web address typed in the text: its == and * are no signs. */
private fun addressAt(line: String, i: Int): String? {
    if (!ADDRESS_START.containsMatchIn(line.substring(i, minOf(i + 6, line.length)))) return null
    if (isLetter(line.getOrNull(i - 1))) return null
    val sign = SIGN_BEFORE.find(line.substring(maxOf(0, i - 3), i))?.value
    var end = line.length
    for (stop in listOfNotNull("](", sign)) {
        val at = line.indexOf(stop, i)
        if (at > 0) end = minOf(end, at)
    }
    val rest = line.substring(i, end)
    val found = addressesIn(rest).firstOrNull()?.takeIf { it.from == 0 } ?: return null
    val address = SIGNS_AT_END.replaceFirst(found.text, "")
    // A sign at the end is part of the address if the address has its pair: x=*1*.
    val last = SIGNS_AT_START.find(rest.substring(address.length))?.value.orEmpty()
    fun plain(text: String) = text.replace("\\", "")
    return if (last.isNotEmpty() && plain(last) in plain(address)) address + last else address
}

private fun keptAt(line: String, i: Int): String? {
    val shape = when (line[i]) {
        '`' -> CODE_SPAN
        ']' -> LINK_TARGET
        else -> return null
    }
    return shape.matchAt(line, i)?.value
}

/** A backslash before = or + only counts next to another one. */
private fun isSign(line: String, i: Int): Boolean {
    val c = line[i]
    if (c !in SIGNS) return false
    return c !in "=+" || line.getOrNull(i + 1) == c ||
        line.startsWith("\\$c", i + 1) || line.getOrNull(i - 2) == c
}

/** One line as characters. */
private fun charsOf(line: String): List<Ch> {
    val chars = ArrayList<Ch>()
    var i = 0
    while (i < line.length) {
        val kept = keptAt(line, i)
        if (kept != null) {
            chars += Ch(KEPT, kept)
            i += kept.length
            continue
        }
        val address = addressAt(line, i)
        if (address != null) {
            chars += Ch(KEPT, address, address = address)
            i += address.length
            continue
        }
        if (line[i] != '\\') {
            chars += Ch(line[i], line[i].toString())
            i++
            continue
        }
        var end = i
        while (end < line.length && line[end] == '\\') end++
        val count = end - i
        if (end < line.length && isSign(line, end)) {
            if (count > 1) chars += Ch('\\', line.substring(i, end - count % 2), bound = true)
            if (count % 2 == 1) {
                chars += Ch(line[end], "\\${line[end]}", soft = true)
                end++
            }
        } else {
            chars += Ch('\\', line.substring(i, end), typed = true)
        }
        i = end
    }
    return chars
}

/** Signs of one kind in a row. */
private class Run(
    val ch: Char,
    val from: Int,
    val to: Int,
    val inWord: Boolean,
    val opens: Boolean,
    val closes: Boolean,
)

/** A backslash is ignored if [all]. */
private fun runsOf(chars: List<Ch>, all: Boolean = false): List<Run> {
    val runs = ArrayList<Run>()
    fun sign(i: Int, ch: Char) = chars.getOrNull(i)?.let { it.ch == ch && (all || !it.soft) } == true
    var i = 0
    while (i < chars.size) {
        val ch = chars[i].ch
        if (ch !in SIGNS || !sign(i, ch)) {
            i++
            continue
        }
        var end = i
        while (sign(end + 1, ch)) end++
        val before = chars.getOrNull(i - 1)?.ch
        val after = chars.getOrNull(end + 1)?.ch
        val alone = ch in "~=+" && end == i
        runs += Run(
            ch,
            i,
            end,
            inWord = isLetter(before) && isLetter(after),
            opens = ch != '`' && !alone && !isSpace(after) && !(ch == '_' && isLetter(before)),
            closes = ch != '`' && !alone && !isSpace(before) && !(ch == '_' && isLetter(after)),
        )
        i = end + 1
    }
    return runs
}

private class Marks(val marks: Set<Run>, val text: Set<Run>)

/**
 * == and ++ stand in ordinary text too: a==b && c==d, C++11 and C++14. Between two words
 * they only mark a part of one word. Gives the runs that mark something and the ones that
 * would, but are text.
 */
private fun wordMarks(chars: List<Ch>, runs: List<Run>): Marks {
    val marks = HashSet<Run>()
    val text = HashSet<Run>()
    for (ch in "=+") {
        val open = ArrayList<Run>()
        for (run in runs) {
            if (run.ch != ch) continue
            val last = open.lastOrNull()
            if (last != null && run.closes) {
                val spaced = last.inWord && run.inWord &&
                    (last.to + 1 until run.from).any { isSpace(chars[it].ch) }
                if (!spaced) {
                    marks += last
                    marks += run
                    open.removeAt(open.lastIndex)
                    continue
                }
                text += open.removeAt(open.lastIndex)
            }
            if (run.opens) open += run
        }
    }
    return Marks(marks, text)
}

// Several lines in one item

private val ITEM = Regex("^ *(?:[-*+] |[0-9]{1,9}\\. )")

internal fun columnOf(line: String): Int = ITEM.find(line)?.value?.length ?: 0

private enum class CodePart { Open, In, Close, None }

private val TICKS = Regex("^$SP*(`{3,})")

/** Tells for one line after another if it belongs to a block of code. */
private fun codeLines(): (String) -> CodePart {
    var fence = 0
    return { line ->
        val ticks = TICKS.find(line)?.groupValues?.get(1)?.length ?: 0
        if (fence > 0) {
            if (ticks < fence || jsTrim(line) != "`".repeat(ticks)) {
                CodePart.In
            } else {
                fence = 0
                CodePart.Close
            }
        } else {
            fence = ticks
            if (ticks > 0) CodePart.Open else CodePart.None
        }
    }
}

/** `/^\n+\s*`{3}/m` without its cost on a note with very many empty lines. */
private fun hasEmptyLineBeforeFence(text: String): Boolean {
    var fence = text.indexOf("```")
    while (fence >= 0) {
        var i = fence - 1
        while (i >= 0 && isJsSpace(text[i])) {
            if (text[i] == '\n' && (i == 0 || text[i - 1] in "\n\r\u2028\u2029")) return true
            i--
        }
        fence = text.indexOf("```", fence + 3)
    }
    return false
}

/** Empty lines at the end of a block of code, as breaks on the line before, so they stay. */
private fun holdCodeEnds(text: String): String {
    if (!hasEmptyLineBeforeFence(text)) return text
    val isCode = codeLines()
    val out = ArrayList<StringBuilder>()
    var start = 0
    for (line in text.split("\n")) {
        val part = isCode(line)
        if (part == CodePart.Open) start = out.size
        if (part == CodePart.Close) {
            while (out.lastOrNull()?.isEmpty() == true && out.size - 1 > start + 1) {
                out.removeAt(out.lastIndex)
                out.last().append(BREAK)
            }
        }
        out += StringBuilder(line)
    }
    return out.joinToString("\n")
}

private val SIGN_UNDER = Regex("^$SP*(?=\\\\*(?:[-*+] |`{3}))|^$SP*[0-9]{1,9}(?=\\\\*\\. )")
private val PLAIN_UNDER = Regex("^($SP*)\\\\(?=\\\\*(?:[-*+] |`{3}))|^($SP*[0-9]{1,9})\\\\(?=\\\\*\\. )")

/** Under an item a sign would start an item or code of its own, so it has a backslash there. */
private fun signUnder(text: String) = SIGN_UNDER.find(text)?.let { "${it.value}\\${text.substring(it.value.length)}" } ?: text

private fun plainUnder(text: String) = PLAIN_UNDER.find(text)
    ?.let { it.groupValues[1] + it.groupValues[2] + text.substring(it.value.length) } ?: text

private val DEEP_LINE = Regex("(?:^|(?<=[\\n\\r\\u2028\\u2029])) {2}")

/** A line that starts where the words of the item above it start belongs to that item. */
private fun joinItems(text: String): String {
    if (!DEEP_LINE.containsMatchIn(text)) return text
    val out = ArrayList<StringBuilder>()
    val isCode = codeLines()
    var column = 0
    for (line in text.split("\n")) {
        val code = isCode(line) != CodePart.None
        if (column > 0 && !code && !ITEM.containsMatchIn(line) && line.startsWith(" ".repeat(column))) {
            out.last().append(BREAK).append(plainUnder(line.substring(column)))
            continue
        }
        column = if (code) 0 else columnOf(line)
        out += StringBuilder(line)
    }
    return out.joinToString("\n")
}

private fun splitItems(text: String): String {
    val isCode = codeLines()
    var column = 0
    return text.split("\n").joinToString("\n") { line ->
        val code = isCode(line) != CodePart.None
        // A line of text that is so far in would slip into the item above it. A hard space holds it back.
        val slips = !code && column > 0 && !ITEM.containsMatchIn(line) && line.startsWith(" ".repeat(column))
        column = if (code) 0 else columnOf(line)
        if (slips) {
            "\u00a0${line.substring(1)}"
        } else {
            val parts = line.split(BREAK)
            parts.mapIndexed { i, part -> if (i > 0) " ".repeat(column) + signUnder(part) else part }.joinToString("\n")
        }
    }
}

// Reading

private val TEXT_START = Regex(
    "^(?:(\\\\+)(?=#{1,6}$SP|>$SP|-{3,}$SP*$END)|$SP*(\\\\+)(?=[-+]$SP|\\[[ xX]?\\]$SP)|$SP*[0-9]{1,9}(\\\\+)(?=\\.$SP))",
)
private val HAS_SIGNS = Regex("[\\\\*=+~]|&#|https?:|www\\.", RegexOption.IGNORE_CASE)
private val REFERENCE = Regex("&#[0-9]{1,7};")
private val SIGN_GROUP = Regex("\\*{1,3}|==|\\+\\+|~~")

private fun reference(c: Char) = "&#${c.code};"

/** A character as a number. Of an address only the first letter. */
private fun asNumber(c: Ch) = if (c.address != null) reference(c.raw[0]) + c.raw.substring(1) else reference(c.ch)

private class Group(
    val from: Int,
    val to: Int,
    val text: String,
    val mirror: String,
    val opens: Boolean,
    val closes: Boolean,
    val opensLate: Boolean,
    val closesEarly: Boolean,
) {
    var used = false
}

/**
 * **Time:**5pm. Markdown does not close a sign between punctuation and a letter, but people
 * type it. Written as a number the letter counts as punctuation.
 */
private fun closeAtLetters(chars: List<Ch>) {
    val groups = ArrayList<Group>()
    var i = 0
    while (i < chars.size) {
        val at = i
        while (i < chars.size && !chars[i].soft && chars[i].ch in "*=+~") i++
        if (i > at) {
            val text = String(CharArray(i - at) { chars[at + it].ch })
            val signs = SIGN_GROUP.findAll(text).map { it.value }.toList()
            if (signs.joinToString("") == text) {
                val before = chars.getOrNull(at - 1)?.let { it.address?.last() ?: it.ch }
                val after = chars.getOrNull(i)?.let { it.address?.first() ?: it.ch }
                groups += Group(
                    from = at,
                    to = i - 1,
                    text = text,
                    mirror = signs.asReversed().joinToString(""),
                    opens = !isSpace(after) && (!isPunct(after) || !isLetter(before)),
                    closes = !isSpace(before) && (!isPunct(before) || !isLetter(after)),
                    // Not for * and ++: 2*(3)*4 and i++;j++ are text.
                    opensLate = isLetter(before) && isPunct(after) && signs.all { it != "*" && it != "++" },
                    closesEarly = isPunct(before) && isLetter(after),
                )
            }
        }
        i++
    }
    groups.forEachIndexed { n, close ->
        if (!close.closes && !close.closesEarly) return@forEachIndexed
        var m = n - 1
        while (m >= 0 && !groups[m].let { !it.used && it.text == close.mirror && (it.opens || it.opensLate) }) m--
        if (m < 0) return@forEachIndexed
        val open = groups[m]
        val late = !open.opens
        if (late && (open.to + 1 until close.from).any { isSpace(chars[it].ch) }) return@forEachIndexed
        if (late) chars[open.from - 1].raw = reference(chars[open.from - 1].ch)
        if (!close.closes) chars[close.to + 1].raw = asNumber(chars[close.to + 1])
        open.used = true
        close.used = true
    }
}

private const val BESIDE = "*=+~`_"
private val REFERENCES = Regex("(?:\\\\?&#[0-9]{1,7};)++")
private val ONE_REFERENCE = Regex("\\\\?&#[0-9]+;")

/** &#65; in a note is those five letters, unless it was written for a sign beside it. */
private fun eachReference(line: String, change: (String) -> String): String = REFERENCES.replace(line) { match ->
    val before = line.getOrNull(match.range.first - 1)
    val after = line.getOrNull(match.range.last + 1)
    if ((before != null && before in BESIDE) || (after != null && after in BESIDE)) {
        match.value
    } else {
        ONE_REFERENCE.replace(match.value) { change(it.value) }
    }
}

private val ADDRESS_SIGN = Regex("\\\\?([*_~=+`])")

private fun readableLine(source: String): String {
    if (!HAS_SIGNS.containsMatchIn(source)) return source
    val start = TEXT_START.find(source)
    if (start != null) {
        val slashes = start.groupValues.drop(1).first { it.isNotEmpty() }
        return start.value + slashes.substring(1) + readableLine(source.substring(start.value.length))
    }
    val line = eachReference(source) { if (it.startsWith("\\")) it else "\\$it" }
    val chars = charsOf(line)
    val isLabel = "](" in line
    chars.forEachIndexed { i, c ->
        if (c.address != null) c.raw = ADDRESS_SIGN.replace(c.address) { "\\" + it.groupValues[1] }
        if (!c.typed) return@forEachIndexed
        val rest = chars.subList(i + 1, minOf(i + 12, chars.size)).raw()
        val ours = c.raw == "\\" && (
            (isLabel && (rest.startsWith("[") || rest.startsWith("]"))) ||
                (rest.startsWith("&") && REFERENCE.find(rest)?.range?.first == 0)
            )
        if (!ours) c.raw += c.raw
    }
    for (run in wordMarks(chars, runsOf(chars)).text) {
        for (c in chars.subList(run.from, run.to + 1)) {
            c.raw = "\\${c.ch}"
            c.soft = true
        }
    }
    closeAtLetters(chars)
    return chars.raw()
}

/** Every line that is not in a code block. */
private fun eachLine(markdown: String, change: (String) -> String): String {
    val isCode = codeLines()
    return markdown.split("\n").joinToString("\n") { if (isCode(it) != CodePart.None) it else change(it) }
}

private val CR = Regex("\\r\\n?")

/** A stored note the way a strict markdown reader has to get it. */
fun readable(note: String): String = eachLine(joinItems(holdCodeEnds(note.replace(CR, "\n"))), ::readableLine)

private val PUT_IN = Regex("\\\\([!-/:-@\\[-`\\{-~])|&#([0-9]{1,7});")

/** `null` for a number that is no character. The extension fails on one, here it stays as typed. */
private fun character(code: String): String? = code.toInt()
    .takeIf { Character.isValidCodePoint(it) }?.let { String(Character.toChars(it)) }

/** What [readable] put in, taken out again. For the preview, on a piece without signs. */
fun plainText(text: String): String = PUT_IN.replace(text) {
    it.groups[1]?.value ?: character(it.groupValues[2]) ?: it.value
}

// Writing

private val DOUBLES = Regex("={2,}|\\+{2,}")
private val NUMBER_SIGN = Regex("&#(?=[0-9]{1,7};)")
private val HIGHLIGHT_ENDS = Regex("^=|(?<!\\\\)=$END")
private val UNDERLINE_ENDS = Regex("^\\+|(?<!\\\\)\\+$END")

/** Text of one styled piece, with a backslash before what would read as a sign. */
fun escapeWords(text: String, highlight: Boolean = false, underline: Boolean = false): String {
    val each = { run: MatchResult -> run.value.map { "\\$it" }.joinToString("") }
    var safe = NUMBER_SIGN.replace(DOUBLES.replace(text, each)) { "\\&#" }
    if (highlight) safe = HIGHLIGHT_ENDS.replace(safe, each)
    if (underline) safe = UNDERLINE_ENDS.replace(safe, each)
    return safe
}

private val SIGN_ESCAPED = Regex("\\\\([*_~=+`])")
private val RULE_OR_FENCE = Regex("^$SP*(?:\\*{3,}|_{3,})$SP*$END|^$SP*`{3}")

private fun withoutBackslashes(line: String): String {
    val chars = charsOf(line)
    for (c in chars) if (c.address != null) c.raw = SIGN_ESCAPED.replace(c.address) { it.groupValues[1] }
    if (chars.none { it.soft } || chars.any { it.bound }) return chars.raw()
    val text = String(CharArray(chars.size) { chars[it].ch })
    // Without the backslash this line would become a rule or a code block.
    if (RULE_OR_FENCE.containsMatchIn(text)) return line
    val runs = runsOf(chars, all = true)
    val softMark = wordMarks(chars, runs).marks
        .filter { r -> (r.from..r.to).any { chars[it].soft } }
        .map { it.ch }.toSet()
    val firstOpens = HashMap<Char, Int>()
    val lastCloses = HashMap<Char, Int>()
    runs.forEachIndexed { n, run ->
        if (run.opens) firstOpens.getOrPut(run.ch) { n }
        if (run.closes) lastCloses[run.ch] = n
    }
    val ticks = line.count { it == '`' } + 1
    var blankBefore = 0
    while (blankBefore < text.length && isJsSpace(text[blankBefore])) blankBefore++
    runs.forEachIndexed { n, run ->
        val pairs = if (run.ch in "=+") {
            run.ch in softMark
        } else {
            (run.opens && (lastCloses[run.ch] ?: -1) > n) || (run.closes && (firstOpens[run.ch] ?: runs.size) < n)
        }
        // Backticks pair up with any other backtick, so only a single one is safe.
        val nearCode = run.ch == '`' && ticks > run.to - run.from + 2
        val startsAList = run.ch == '*' && isSpace(chars.getOrNull(run.to + 1)?.ch) && run.from <= blankBefore
        val all = chars.subList(run.from, run.to + 1)
        if (pairs || nearCode || startsAList || all.any { !it.soft }) return@forEachIndexed
        for (c in all) c.raw = c.ch.toString()
    }
    return chars.raw()
}

private val SPLIT_START = Regex("&#(104|72|119|87);(?=ttps?(?::|&#58;)//|ww(?:\\.|&#46;))", RegexOption.IGNORE_CASE)
private val SPLIT_COLON = Regex("(https?)&#58;(?=//)", RegexOption.IGNORE_CASE)
private val SPLIT_DOT = Regex("(www)&#46;", RegexOption.IGNORE_CASE)

/** [readable] knows an address, so one that a writer broke up can be whole again. */
private fun wholeAddresses(line: String): String {
    val started = SPLIT_START.replace(line) { it.groupValues[1].toInt().toChar().toString() }
    return SPLIT_DOT.replace(SPLIT_COLON.replace(started) { it.groupValues[1] + ":" }) { it.groupValues[1] + "." }
}

private val LINE_START = Regex("^$SP*([0-9]{1,9})?")
private val SLASH_BEFORE_DOT = Regex("^\\\\+(?=\\.)")
private val SLASH_BEFORE_SIGN = Regex("^\\\\+(?=[#>+\\[-])")

/** Text that would read as another kind of line ([isOther]), with the backslash that stops it. */
fun asText(line: String, isOther: (String) -> Boolean): String {
    val match = LINE_START.find(line)!!
    val start = match.value
    val rest = line.substring(start.length)
    val slashes = if (match.groups[1] != null) SLASH_BEFORE_DOT else SLASH_BEFORE_SIGN
    return if (isOther(start + slashes.replaceFirst(rest, ""))) "$start\\$rest" else line
}

private val PLAIN_REFERENCE = Regex("(?<!\\\\)&#([0-9]{1,7});")

/** The numbers written for letters beside a sign, as letters where they are read the same. */
private fun withoutReferences(line: String): String {
    if (!REFERENCE.containsMatchIn(line)) return line
    val clean = PLAIN_REFERENCE.replace(line) { character(it.groupValues[1]) ?: it.value }
    val chars = charsOf(clean)
    closeAtLetters(chars)
    return if (chars.raw() == line) clean else line
}

private val END_REFERENCE = Regex("(?<!\\\\)&#(92|32);(?=\\u1680|$END)")

/** So does a backslash or a space at the end of a line, where strict markdown reads a line break. */
private fun plainEnds(line: String) = END_REFERENCE.replace(line) { it.groupValues[1].toInt().toChar().toString() }

private val DOUBLE_MARK = Regex("==|\\+\\+")

/** A mark from inside one word to inside another would read as two comparisons. */
private fun markAcrossWords(line: String): String {
    if (!DOUBLE_MARK.containsMatchIn(line)) return line
    val chars = charsOf(line)
    for (run in wordMarks(chars, runsOf(chars)).text) {
        chars[run.from - 1].raw = reference(chars[run.from - 1].ch)
    }
    return chars.raw()
}

/** A note the way it is stored: only the backslashes that keep two signs from pairing up stay. */
fun tidy(markdown: String): String = splitItems(
    eachLine(markdown.replace(HOLD.toString(), "")) { line ->
        eachReference(withoutReferences(withoutBackslashes(markAcrossWords(wholeAddresses(plainEnds(line)))))) {
            it.removePrefix("\\")
        }
    },
)
