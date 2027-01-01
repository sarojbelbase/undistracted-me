package me.undistracted.model.events

import java.net.IDN
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

// Port of app/utilities/calendarEvent.js: a Google Calendar item as the app keeps it.

/** Google's event colors by colorId. They belong to the person's calendar, not to the look. */
val GOOGLE_COLORS: Map<String, String> = listOf(
    "7986cb", "33b679", "8e24aa", "e67c73", "f6bf26", "f4511e", "039be5", "616161", "3f51b5", "0b8043", "d50000",
).withIndex().associate { (i, hex) -> "${i + 1}" to "#$hex" }

private val ANSWERS = mapOf("accepted" to "yes", "declined" to "no", "tentative" to "maybe", "needsAction" to "waiting")
private val RANK = mapOf("yes" to 1, "maybe" to 2, "waiting" to 3, "no" to 4)
private const val MAX_PEOPLE = 12

// ── Addresses ────────────────────────────────────────────────────────────────

private class Url(val href: String, val host: String, val path: String)

private fun String.encode(set: String): String = buildString {
    for (byte in this@encode.toByteArray()) {
        val code = byte.toInt() and 0xff
        if (code <= 0x20 || code >= 0x7f || set.indexOf(code.toChar()) >= 0) append("%%%02X".format(code)) else append(code.toChar())
    }
}

/** What the browser's `new URL` makes of a web address, null for anything else. */
private fun parseUrl(value: String): Url? {
    val text = value.trim { it <= ' ' }.filterNot { it == '\t' || it == '\n' || it == '\r' }
    val scheme = text.substringBefore(':', "").lowercase()
    if (scheme != "http" && scheme != "https") return null
    var rest = text.substringAfter(':')
    val fragment = rest.indexOf('#').takeIf { it >= 0 }?.let { rest.substring(it + 1).also { _ -> rest = rest.take(it) } }
    val query = rest.indexOf('?').takeIf { it >= 0 }?.let { rest.substring(it + 1).also { _ -> rest = rest.take(it) } }
    rest = rest.replace('\\', '/').trimStart('/')
    val slash = rest.indexOf('/').let { if (it < 0) rest.length else it }
    val authority = rest.take(slash)
    val user = authority.substringBeforeLast('@', "")
    var host = authority.substringAfterLast('@')
    var port = ""
    val colon = host.lastIndexOf(':')
    if (colon > host.lastIndexOf(']')) {
        port = host.substring(colon + 1)
        host = host.take(colon)
    }
    if (port.isNotEmpty()) {
        val number = port.toIntOrNull()?.takeIf { it in 0..65535 && port.all(Char::isDigit) } ?: return null
        port = if (number == if (scheme == "http") 80 else 443) "" else ":$number"
    }
    if (host.isEmpty() || host.any { it <= ' ' || it in "<>^|%#?/\\" }) return null
    host = if (host.startsWith("[")) {
        host.lowercase()
    } else {
        runCatching { IDN.toASCII(host.lowercase(), IDN.ALLOW_UNASSIGNED) }.getOrNull() ?: return null
    }

    val segments = mutableListOf<String>()
    val raw = rest.substring(slash).removePrefix("/").split('/')
    raw.forEachIndexed { i, segment ->
        val dots = segment.replace("%2e", ".", ignoreCase = true)
        when (dots) {
            ".." -> segments.removeLastOrNull()
            "." -> Unit
            else -> segments += segment.encode("\"#<>?`{}^")
        }
        if ((dots == "." || dots == "..") && i == raw.lastIndex) segments += ""
    }
    val path = "/" + segments.joinToString("/")
    val login = if (user.isEmpty()) {
        ""
    } else {
        val name = user.substringBefore(':').encode("\"#<>?`{}/:;=@[\\]^|")
        val password = user.substringAfter(':', "").encode("\"#<>?`{}/:;=@[\\]^|")
        if (password.isEmpty()) "$name@" else "$name:$password@"
    }
    val tail = (query?.let { "?" + it.encode("\"#<>'") }.orEmpty()) + (fragment?.let { "#" + it.encode("\"<>`") }.orEmpty())
    return Url("$scheme://$login$host$port$path$tail", host, path)
}

/** The address when it is a web link, else null. */
fun webUrl(value: String?): String? = value?.let(::parseUrl)?.href

// ── Text ─────────────────────────────────────────────────────────────────────

/** A piece of a description: words, with [href] when they are a link. */
data class TextPart(val text: String, val href: String? = null)

private val NAMED = mapOf(
    "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to " ", "ndash" to "\u2013",
    "mdash" to "\u2014", "hellip" to "\u2026", "lsquo" to "\u2018", "rsquo" to "\u2019", "ldquo" to "\u201C",
    "rdquo" to "\u201D", "bull" to "\u2022", "middot" to "\u00B7",
)

/** What `\s` is in JavaScript. */
private const val SPACE = "\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF"
private val TRIM = Regex("^[$SPACE]+|[$SPACE]+$")

private val ENTITY = Regex("&(#x[0-9a-f]+|#[0-9]+|[a-z]+);", RegexOption.IGNORE_CASE)

private fun decode(text: String): String = ENTITY.replace(text) { m ->
    val name = m.groupValues[1]
    if (name[0] != '#') return@replace NAMED[name.lowercase()] ?: m.value
    val code = if (name[1].lowercaseChar() == 'x') name.substring(2).toLongOrNull(16) else name.substring(1).toLongOrNull()
    if (code != null && code <= 0x10ffff) String(Character.toChars(code.toInt())) else m.value
}

private fun tag(pattern: String) = Regex(pattern, RegexOption.IGNORE_CASE)

private val BR = tag("<br[$SPACE]*/?>")
private val BLOCK_END = tag("</(p|div|h[1-6]|ul|ol|tr)[$SPACE]*>")
private val BLOCK_START = tag("<(p|div|h[1-6]|ul|ol|tr)([$SPACE][^>]*)?>")
private val ITEM = tag("<li([$SPACE][^>]*)?>")
// A tag name is followed by a space, a slash or the end, so "<asha@example.com>" stays.
private val TAG = tag("</?[a-z][a-z0-9-]*(?=[$SPACE/>])[^>]*>|<!--[\\s\\S]*?-->|<![a-z][^>]*>")

private fun stripTags(html: String): String = decode(
    html.replace(BR, "\n").replace(BLOCK_END, "\n").replace(BLOCK_START, "\n").replace(ITEM, "\n\u2022 ").replace(TAG, ""),
)

private val BARE_LINK = Regex("https?://[^$SPACE<>\"']+")
private val END_MARKS = Regex("[.,;:!?)\\]]+$")

private fun linked(text: String): List<TextPart> {
    val parts = mutableListOf<TextPart>()
    var from = 0
    for (match in BARE_LINK.findAll(text)) {
        val found = match.value.replace(END_MARKS, "")
        val href = webUrl(found) ?: continue
        if (match.range.first > from) parts += TextPart(text.substring(from, match.range.first))
        parts += TextPart(found, href)
        from = match.range.first + found.length
    }
    if (from < text.length) parts += TextPart(text.substring(from))
    return parts
}

private val SCRIPT = tag("<(script|style)\\b[\\s\\S]*?(</\\1[$SPACE]*>|\\z)")
private val ANGLED = tag("<(https?://[^$SPACE<>]+)>")
private val ANCHOR = tag("<a\\b[^>]*?\\bhref[$SPACE]*=[$SPACE]*[\"']([^\"']*)[\"'][^>]*>([\\s\\S]*?)</a[$SPACE]*>")
// Stands for a link while the markup around it is taken out.
private val HELD = Regex("\u0000([0-9]+)\u0000")
private val AROUND_BREAK = Regex("[$SPACE&&[^\\n]]*\\n[$SPACE&&[^\\n]]*")

/** A description, which may be HTML, as plain parts. Only web addresses become links. */
fun textParts(html: String): List<TextPart> {
    val links = mutableListOf<TextPart>()
    val source = html.replace("\u0000", "")
        .replace(Regex("\r\n?"), "\n")
        .replace(SCRIPT, "")
        .replace(ANGLED, "$1")
        .replace(ANCHOR) { m ->
            val (address, inner) = m.destructured
            val href = webUrl(decode(address)) ?: return@replace inner
            links += TextPart(stripTags(inner).replace(TRIM, "").ifEmpty { href }, href)
            "\u0000${links.size - 1}\u0000"
        }
    val text = stripTags(source).replace(AROUND_BREAK, "\n").replace(Regex("\n{3,}"), "\n\n").replace(TRIM, "")
    val parts = mutableListOf<TextPart>()
    var from = 0
    for (match in HELD.findAll(text)) {
        parts += linked(text.substring(from, match.range.first))
        links.getOrNull(match.groupValues[1].toInt())?.let(parts::add)
        from = match.range.last + 1
    }
    parts += linked(text.substring(from))
    return parts
}

fun plainText(html: String): String = textParts(html).joinToString("") { it.text }

// ── Calls ────────────────────────────────────────────────────────────────────

private class Call(val name: String, val host: Regex, val path: Regex)

private val CALLS = listOf(
    Call("Zoom", Regex("(^|\\.)zoom\\.(us|com)$"), Regex("^/(j|my|w|s|wc)/")),
    Call("Microsoft Teams", Regex("^teams\\.(microsoft|live)\\.com$"), Regex("^/(l/meetup-join|meet)/")),
    Call("Google Meet", Regex("^meet\\.google\\.com$"), Regex("^/.")),
    Call("Webex", Regex("(^|\\.)webex\\.com$"), Regex("/(meet|join|j\\.php|m/)")),
)

private fun callAt(href: String): Call? {
    val url = parseUrl(href) ?: return null
    return CALLS.firstOrNull { it.host.containsMatchIn(url.host) && it.path.containsMatchIn(url.path) }
}

private fun call(name: String, url: String) = buildJsonObject {
    put("name", name)
    put("url", url)
}

private fun JsonObject.obj(key: String) = this[key] as? JsonObject
private fun JsonObject.list(key: String) = (this[key] as? JsonArray).orEmpty().filterIsInstance<JsonObject>()
private fun JsonObject.flag(key: String) = text(key).let { it.isNotEmpty() && it != "false" && it != "0" }

private fun callOf(item: JsonObject): JsonObject? {
    val data = item.obj("conferenceData")
    val video = data?.list("entryPoints")?.firstOrNull { it.text("entryPointType") == "video" }
    webUrl(video?.text("uri"))?.let { url ->
        val name = data?.obj("conferenceSolution")?.text("name").orEmpty()
        return call(name.ifEmpty { callAt(url)?.name ?: "Video call" }, url)
    }
    webUrl(item.text("hangoutLink"))?.let { return call("Google Meet", it) }
    for (text in listOf(item.text("location"), item.text("description"))) {
        for (part in textParts(text)) {
            val href = part.href ?: continue
            callAt(href)?.let { return call(it.name, href) }
        }
    }
    return null
}

// ── Guests ───────────────────────────────────────────────────────────────────

private fun nameOf(who: JsonObject?) = who?.text("displayName").orEmpty().ifEmpty { who?.text("email").orEmpty() }

private class Guest(val json: JsonObject, val status: String, val me: Boolean, val rank: Int)

private fun guestsOf(item: JsonObject): Map<String, kotlinx.serialization.json.JsonElement> {
    val list = item.list("attendees").filterNot { it.flag("resource") }
    if (list.isEmpty()) return emptyMap()
    val guests = list.map {
        val status = ANSWERS[it.text("responseStatus")] ?: "waiting"
        val me = it.flag("self")
        val json = buildJsonObject {
            put("name", nameOf(it))
            put("status", status)
            put("me", me)
            put("optional", it.flag("optional"))
        }
        Guest(json, status, me, if (it.flag("organizer")) 0 else RANK.getValue(status))
    }
    val count = buildJsonObject {
        put("all", guests.size)
        for (status in listOf("yes", "no", "maybe", "waiting")) put(status, guests.count { it.status == status })
        if (item.flag("attendeesOmitted")) put("omitted", true)
    }
    val found = mutableMapOf(
        "people" to JsonArray(guests.sortedBy { it.rank }.take(MAX_PEOPLE).map { it.json }),
        "peopleCount" to count,
    )
    guests.firstOrNull { it.me }?.let { found["answer"] = JsonPrimitive(it.status) }
    return found
}

// ── The event ────────────────────────────────────────────────────────────────

private fun String.cut(from: Int, to: Int) = if (from >= length) "" else substring(from, minOf(to, length))

/** One item of the Events list of the Calendar API. */
fun fromGoogle(item: JsonObject): JsonObject {
    val call = callOf(item)
    val organizer = item.obj("organizer")?.takeUnless { it.flag("self") }.let(::nameOf)
    val files = (item["attachments"] as? JsonArray)?.size ?: 0
    fun moment(key: String): Pair<String, String> {
        val moment = item.obj(key)
        val time = moment?.text("dateTime").orEmpty()
        return time.ifEmpty { moment?.text("date").orEmpty() }.cut(0, 10) to time.cut(11, 16)
    }
    fun orNull(key: String) = item.text(key).let { if (it.isEmpty()) JsonNull else JsonPrimitive(it) }
    val (startDate, startTime) = moment("start")
    val (endDate, endTime) = moment("end")
    return buildJsonObject {
        put("id", "gcal_${if ("id" in item) item.text("id") else "undefined"}")
        put("title", item.text("summary").ifEmpty { "(No title)" })
        put("description", item.text("description"))
        put("startDate", startDate)
        put("startTime", startTime)
        put("endDate", endDate)
        put("endTime", endTime)
        put("htmlLink", orNull("htmlLink"))
        put("meetLink", orNull("hangoutLink"))
        put("_source", "gcal")
        if (item.text("location").isNotEmpty()) put("location", item.text("location"))
        if (call != null) put("call", call)
        if (organizer.isNotEmpty()) put("organizer", organizer)
        for ((key, value) in guestsOf(item)) put(key, value)
        if (item.text("status") == "tentative") put("tentative", true)
        if (item.text("recurringEventId").isNotEmpty()) put("repeats", true)
        if (files > 0) put("files", files)
        GOOGLE_COLORS[item.text("colorId")]?.let { put("color", it) }
    }
}
