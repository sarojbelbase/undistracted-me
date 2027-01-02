package me.undistracted.model.bookmark

import java.net.IDN
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

// Ports of app/utilities/favicon.js, shorthandFromUrl of app/utilities/index.js and linkFrom
// of app/utilities/sanitize.js, function by function.

/** The extension keeps this many. A new one past it drops the oldest. */
const val BOOKMARK_LIMIT = 20

/** From this many the phone says that the limit is near. */
const val BOOKMARK_WARN = 18

/** One of `bm`. Its address is its id. */
data class Bookmark(
    val url: String,
    val title: String,
    val iconMode: String,
    val addedAt: Long,
    val json: JsonObject = JsonObject(emptyMap()),
) {
    /** What it is called on the phone: its title, else a name made of the address. */
    val name: String get() = title.trim().ifEmpty { shorthandFromUrl(url) }

    companion object {
        fun read(json: JsonObject): Bookmark? {
            fun text(field: String) = (json[field] as? JsonPrimitive)?.takeIf { it.isString }?.content
            val url = text("url")?.takeIf { it.isNotEmpty() } ?: return null
            return Bookmark(
                url = url,
                title = text("title").orEmpty(),
                iconMode = text("iconMode") ?: "favicon",
                addedAt = (json["addedAt"] as? JsonPrimitive)?.longOrNull ?: 0L,
                json = json,
            )
        }
    }
}

private val SCHEME = Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE)
private val WEB_SCHEME = Regex("^https?://", RegexOption.IGNORE_CASE)
private val OWN_MACHINE = Regex("^(localhost|\\d+(\\.\\d+){3})([:/]|$)", RegexOption.IGNORE_CASE)
private val PARTS = Regex("^(https?):[/\\\\]*([^/\\\\?#]*)([^?#]*)(\\?[^#]*)?(#.*)?$", RegexOption.IGNORE_CASE)
private val BAD_HOST = Regex("[\\u0000-\\u0020<>\\[\\]^|%\\\\]")

/** What `new URL()` makes of an http or https address, `null` when it is none. */
private class Url(val scheme: String, val user: String, val host: String, val port: String, val rest: String) {
    val href get() = "$scheme://$user$host$port$rest"
}

private fun escape(text: String, unsafe: String): String {
    val out = StringBuilder()
    for (byte in text.toByteArray(Charsets.UTF_8)) {
        val code = byte.toInt() and 0xFF
        if (code <= 0x20 || code >= 0x7F || code.toChar() in unsafe) out.append("%%%02X".format(code)) else out.append(code.toChar())
    }
    return out.toString()
}

private fun parse(value: String): Url? {
    val match = PARTS.matchEntire(value) ?: return null
    val (scheme, authority, path, query, fragment) = match.destructured
    val user = authority.substringBeforeLast('@', "")
    var host = authority.substringAfterLast('@')
    var port = ""
    val colon = host.lastIndexOf(':')
    if (colon > host.lastIndexOf(']')) {
        val digits = host.substring(colon + 1)
        host = host.substring(0, colon)
        if (digits.isNotEmpty()) {
            val number = digits.takeIf { d -> d.all { it in '0'..'9' } }?.toIntOrNull()?.takeIf { it <= 65535 } ?: return null
            val usual = if (scheme.equals("https", true)) 443 else 80
            if (number != usual) port = ":$number"
        }
    }
    if (!host.startsWith("[")) {
        host = runCatching { IDN.toASCII(host, IDN.ALLOW_UNASSIGNED) }.getOrNull() ?: return null
        if (host.isEmpty() || BAD_HOST.containsMatchIn(host)) return null
    }
    val clean = escape(path.replace('\\', '/').ifEmpty { "/" }, "\"<>`{}")
    return Url(
        scheme.lowercase(),
        if (user.isEmpty()) "" else "$user@",
        host.lowercase(),
        port,
        clean + escape(query, "\"<>'") + escape(fragment, "\"<>`"),
    )
}

private fun sanitize(value: String): Url? {
    val trimmed = value.trim()
    if (trimmed.isEmpty()) return null
    if (SCHEME.containsMatchIn(trimmed)) return parse(trimmed)
    return parse("https://$trimmed")
}

/**
 * The link somebody types into a field: "github.com" and "https://github.com" are the same
 * one. Empty while it is not a link yet, so a lone word is not taken for a site.
 */
fun linkFrom(text: String): String {
    val typed = text.trim()
    if (typed.any { it.isWhitespace() }) return ""
    if (WEB_SCHEME.containsMatchIn(typed)) return sanitize(typed)?.href.orEmpty()
    // Your own machine has no certificate.
    if (OWN_MACHINE.containsMatchIn(typed)) return sanitize("http://$typed")?.href.orEmpty()
    val link = sanitize(typed) ?: return ""
    return if ('.' in link.host) link.href else ""
}

/** The host of an address, the whole text when it is none. */
fun getHostname(url: String): String = parse(if (url.startsWith("http")) url else "https://$url")?.host ?: url

private val GENERIC_SUBDOMAINS = setOf(
    "www", "app", "web", "m", "mobile", "my", "go", "login", "auth", "api",
    "dev", "staging", "beta", "secure", "portal",
)

/** "https://app.github.com/x" is "Github". */
fun shorthandFromUrl(url: String): String {
    val host = parse(url)?.host ?: return url.ifEmpty { "?" }.take(1).uppercase()
    val labels = host.split('.')
    var at = 0
    while (labels.size - at > 2 && labels[at] in GENERIC_SUBDOMAINS) at++
    val part = labels[at].ifEmpty { labels[0] }
    return part.take(1).uppercase() + part.drop(1)
}

/** The hue of the color behind the letter of a site, as `nameToColor`: 62% saturation, 48% light. */
fun nameHue(name: String): Int {
    if (name.isEmpty()) return 220
    var hash = 0L
    for (i in name.indices) {
        val shifted = (hash.toInt() shl 5).toLong()
        hash = Character.codePointAt(name, i) + (shifted - hash)
    }
    return (Math.abs(hash) % 360).toInt()
}

private val PRIVATE_HOST = Regex("^localhost$|\\.local$|\\.internal$|^127\\.|^192\\.168\\.|^10\\.|^\\[?::1\\]?$")

/** The host whose icon may be asked for, `null` for one that never leaves the phone. */
fun iconHost(url: String): String? {
    val host = getHostname(url)
    if (PRIVATE_HOST.containsMatchIn(host)) return null
    return host.takeIf { '.' in it && !it.startsWith("chrome-") && !it.startsWith("moz-") }
}
