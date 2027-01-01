package me.undistracted.model.notes

import me.undistracted.sync.jsTrim

// The parts of JavaScript's regular expressions that differ here: `\s` is wider there than
// on the JVM, and `\d` is narrower there than on Android. So no pattern of this package uses
// `\s`, `\S`, `\d` or `$`.

private const val SPACES =
    "\\u0009-\\u000D\\u0020\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF"

internal const val SP = "[$SPACES]"
internal const val NOT_SP = "[^$SPACES]"

/** JavaScript's `.` without the `s` flag. */
internal const val ANY = "[^\\n\\r\\u2028\\u2029]"

internal const val END = "\\z"

internal fun isJsSpace(c: Char): Boolean = jsTrim(c.toString()).isEmpty()
