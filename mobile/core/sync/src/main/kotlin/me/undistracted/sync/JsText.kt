package me.undistracted.sync

// Text functions of JS that Kotlin does differently.

/** What JS counts as white space and line ends. Not U+001C to U+001F or U+0085. */
private fun isJsSpace(c: Char): Boolean =
    c in '\t'..'\r' || c == '\u2028' || c == '\u2029' || c == '\ufeff' ||
        Character.getType(c) == Character.SPACE_SEPARATOR.toInt()

/** `s.trim()` of JS. */
fun jsTrim(s: String): String = s.trim(::isJsSpace)

private const val UNRESERVED = "-_.!~*'()"
private const val HEX = "0123456789ABCDEF"

/** As in JS. Throws [IllegalArgumentException] on a lone surrogate. */
fun encodeURIComponent(s: String): String = buildString {
    for (byte in utf8 { s.encodeToByteArray(throwOnInvalidSequence = true) }) {
        val b = byte.toInt() and 0xff
        val c = b.toChar()
        if (c in 'A'..'Z' || c in 'a'..'z' || c in '0'..'9' || c in UNRESERVED) {
            append(c)
        } else {
            append('%').append(HEX[b shr 4]).append(HEX[b and 15])
        }
    }
}

/** As in JS. Throws [IllegalArgumentException] on a bad escape or bytes that are not UTF-8. */
fun decodeURIComponent(s: String): String = buildString {
    var i = 0
    while (i < s.length) {
        if (s[i] != '%') {
            append(s[i++])
            continue
        }
        // A whole run of escapes at once: one character may take several of them.
        val bytes = mutableListOf<Byte>()
        while (i < s.length && s[i] == '%') {
            require(i + 2 < s.length) { "URI malformed" }
            bytes += (hex(s[i + 1]) * 16 + hex(s[i + 2])).toByte()
            i += 3
        }
        append(utf8 { bytes.toByteArray().decodeToString(throwOnInvalidSequence = true) })
    }
}

private fun hex(c: Char): Int = HEX.indexOf(if (c in 'a'..'f') c - 32 else c).also { require(it >= 0) { "URI malformed" } }

private fun <T> utf8(block: () -> T): T = try {
    block()
} catch (e: java.nio.charset.CharacterCodingException) {
    throw IllegalArgumentException("URI malformed", e)
}
