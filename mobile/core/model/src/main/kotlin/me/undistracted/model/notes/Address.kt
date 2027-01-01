package me.undistracted.model.notes

import me.undistracted.sync.jsTrim

// app/widgets/notes/editor/address.js. A typed address is a link in the editor
// (autoLinks.js) and in the preview by these rules, and the note keeps it as plain text.

/** [from] and [to] are places in the text that was searched. */
data class Address(val from: Int, val to: Int, val text: String, val url: String)

private val SCHEME = Regex("^(?:https?://|mailto:|tel:)", RegexOption.IGNORE_CASE)
private val HOST = Regex(
    "^(?:localhost|[\\p{L}\\p{M}\\p{N}-]++(?:\\.[\\p{L}\\p{M}\\p{N}-]++)*\\.[\\p{L}\\p{M}]{2,}|" +
        "[0-9]{1,3}(?:\\.[0-9]{1,3}){3})(?::[0-9]+)?(?:[/?#]$NOT_SP*)?$END",
    RegexOption.IGNORE_CASE,
)
private val HOST_ONLY_HTTP = Regex("^(?:localhost|[0-9])", RegexOption.IGNORE_CASE)
private const val NOT_SP_AT = "(?:(?![@/])$NOT_SP)"
private val MAIL = Regex("^$NOT_SP_AT+@$NOT_SP_AT+\\.$NOT_SP_AT+$END")
private val SPACE = Regex(SP)

/** `example.com` becomes `https://example.com`. `null` when it cannot be opened. */
fun cleanAddress(typed: String?): String? {
    val text = jsTrim(typed.orEmpty())
    if (text.isEmpty() || SPACE.containsMatchIn(text)) return null
    if (SCHEME.containsMatchIn(text)) return text.takeIf { SCHEME.replaceFirst(it, "").isNotEmpty() }
    if (MAIL.containsMatchIn(text)) return "mailto:$text"
    if (!HOST.containsMatchIn(text)) return null
    return "${if (HOST_ONLY_HTTP.containsMatchIn(text)) "http" else "https"}://$text"
}

private const val CLOSING = ".,;:!?*_~|]}"
private val IN_TEXT = Regex(
    "(?<![\\p{L}\\p{M}\\p{N}])(?:https?://|www\\.)[^${SP.removeSurrounding("[", "]")}<>\"'`]++",
    RegexOption.IGNORE_CASE,
)
private val SIGNS_AFTER = Regex("^[*_~]+")
private val LOOKS_REAL = Regex("[\\p{L}\\p{M}\\p{N}]\\.[\\p{L}\\p{N}]|localhost")

/** The address at the start of a word. Closing signs are not part of it. */
private fun addressOf(word: String): Pair<String, String>? {
    var found = word.trimEnd { it in CLOSING }
    // `(see https://a.com)` ends before the bracket, `/Foo_(bar)` does not.
    var closing = found.count { it == ')' }
    val opening = found.count { it == '(' }
    while (found.endsWith(")") && closing > opening) {
        closing--
        val shorter = found.dropLast(1).trimEnd { it in CLOSING }
        closing -= found.substring(shorter.length, found.length - 1).count { it == ')' }
        found = shorter
    }
    // `?c=*1*` has the pair of its last sign, so that belongs to it.
    val last = SIGNS_AFTER.find(word.substring(found.length))?.value
    if (last != null && last in found) found += last
    val url = cleanAddress(found) ?: return null
    return if (LOOKS_REAL.containsMatchIn(found)) found to url else null
}

/** The web addresses in a text. */
fun addressesIn(text: String): List<Address> = IN_TEXT.findAll(text).mapNotNull { match ->
    addressOf(match.value)?.let { (found, url) ->
        Address(match.range.first, match.range.first + found.length, found, url)
    }
}.toList()

private val OPENABLE = Regex("^(?:https?://|www\\.|mailto:)$NOT_SP+$END", RegexOption.IGNORE_CASE)

fun isAddress(text: String): Boolean = OPENABLE.containsMatchIn(jsTrim(text)) && cleanAddress(text) != null
