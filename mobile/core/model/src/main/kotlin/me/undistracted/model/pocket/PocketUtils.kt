package me.undistracted.model.pocket

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// Port of app/widgets/pocket/utils.js, function by function. Times come in as parameters:
// [now] is the clock and [zone] the time zone of the device. No Android or system clock here.

/** Why a text was saved: a link from a page, a copy from a code block, or nothing special. */
data class KindContext(val fromLink: Boolean = false, val fromPage: Boolean = false, val codeContext: Boolean = false)

/** The result of [cleanText]. */
data class CleanText(val text: String, val truncated: Boolean)

/** One page of a list grouped by page. */
data class PageGroup(val pageUrl: String, val title: String, val items: List<PocketItem>, val latest: Long)

/** [groupByPage]: pages, items with no page, and whether there are two pages or more. */
data class PageGroups(val pages: List<PageGroup>, val ungrouped: List<PocketItem>, val multiPage: Boolean)

/** One website of a list grouped by site. */
data class SiteGroup(val host: String, val items: List<PocketItem>, val latest: Long)

private val TRACKING_PARAMS = setOf("fbclid", "gclid", "mc_cid", "igshid")
private val VALID_KINDS = setOf("link", "sentence", "paragraph", "code")
private val CODE_MARKERS = listOf(
    Regex("=>"),
    Regex("\\bfunction\\b"),
    Regex("\\bdef\\s"),
    Regex("\\bimport\\s"),
    Regex("\\b(class|const|let|var)\\b"),
    Regex("[{}]"),
    Regex(";"),
    Regex("</[a-zA-Z]"),
)
private val INDENTED = Regex("^( {2,}|\t)")
private val URL_PARTS = Regex(
    "^([A-Za-z][A-Za-z0-9+.-]*):(?://([^/?#]*))?([^?#]*)(?:\\?([^#]*))?(?:#(.*))?$",
    RegexOption.DOT_MATCHES_ALL,
)
private val WHITESPACE = Regex("\\s")
private val IP_HOST = Regex("^\\d{1,3}(\\.\\d{1,3}){3}$")
private val WWW_PREFIX = Regex("^www\\.")
private val HTML_TAG = Regex("</?[a-zA-Z][^>]*>")
private val JSON_START = Regex("^\\s*[{\\[]")
private val COLON = Regex(":\\s*")
private val C_START = Regex("^(#include|int\\s+main|using\\s+namespace)")
private val PY_START = Regex("^(def|class)\\s")
private val JAVA_START = Regex("^(public\\s+class|package\\s)")
private val JS_WORDS = Regex("\\b(function|const|let|var|=>|export|import)\\b")
private val BLANK_LINES = Regex("\n{3,}")
private val CRLF = Regex("\r\n?")
private val PALETTE_WITHOUT_GREY = FOLDER_COLORS.filter { it != "slate" }
private const val DAY_MS = 86_400_000L

/** No item or folder can have these: "~" is where the order of a list is stored. */
private val RESERVED_IDS = setOf("", "~")

/** code-likeness score: one point for each kind of marker that is there (0..N). */
fun codeLikeness(text: String): Int {
    var score = CODE_MARKERS.count { it.containsMatchIn(text) }
    val lines = text.split("\n")
    if (lines.size > 1 && lines.drop(1).any { INDENTED.containsMatchIn(it) }) score += 1
    return score
}

/** True when the text is exactly one http or https address. */
fun isSingleHttpUrl(text: String): Boolean {
    if (WHITESPACE.containsMatchIn(text)) return false
    val p = parseUrl(text) ?: return false
    return (p.scheme == "http" || p.scheme == "https") && p.host.isNotEmpty()
}

/** Kind of a saved text: "link", "sentence", "paragraph" or "code". */
fun classifyKind(text: String?, context: KindContext = KindContext()): String {
    val t = (text ?: "").trim()
    if (t.isEmpty()) return "paragraph"
    if (context.fromLink || context.fromPage || isSingleHttpUrl(t)) return "link"
    if (context.codeContext || (codeLikeness(t) >= 2 && (t.contains("\n") || t.length >= 20))) return "code"
    if (!t.contains("\n") && t.length <= 280) return "sentence"
    return "paragraph"
}

/** Drops utm_*, fbclid, gclid, mc_cid and igshid from an http or https address. Other text is kept. */
fun cleanUrl(url: String): String {
    val p = parseUrl(url) ?: return url
    if (p.scheme != "http" && p.scheme != "https") return url
    if (p.host.isEmpty()) return url
    val query = p.query
    var kept: String? = query
    var removed = false
    if (query != null) {
        val params = query.split("&").filter { it.isNotEmpty() }
        val left = params.filterNot { raw ->
            val key = formDecode(raw.substringBefore("="))
            val drop = key.startsWith("utm_") || key in TRACKING_PARAMS
            if (drop) removed = true
            drop
        }
        if (removed) kept = left.joinToString("&") { raw ->
            formEncode(formDecode(raw.substringBefore("="))) + "=" + formEncode(formDecode(raw.substringAfter("=", "")))
        }.ifEmpty { null }
    }
    val host = p.host + if (p.port.isNotEmpty() && p.port != defaultPort(p.scheme)) ":${p.port}" else ""
    val userinfo = if (p.userinfo != null) "${p.userinfo}@" else ""
    return p.scheme + "://" + userinfo + host + p.path.ifEmpty { "/" } +
        (if (kept != null) "?$kept" else "") + (if (p.fragment != null) "#${p.fragment}" else "")
}

/** Cleans a text: newlines as \n, trimmed, at most two blank lines in a row, at most 20,000 characters. */
fun cleanText(text: String?): CleanText {
    var t = CRLF.replace(text ?: "", "\n").trim()
    t = BLANK_LINES.replace(t, "\n\n")
    val truncated = t.length > MAX_TEXT_LENGTH
    if (truncated) t = t.substring(0, MAX_TEXT_LENGTH)
    return CleanText(t, truncated)
}

/** The text without the spaces at its ends. */
fun normalizeText(text: String?): String = (text ?: "").trim()

/** The key two texts share when they are the same: kind and trimmed text. */
fun dedupeKey(item: PocketItem): String = "${item.kind}\u0000${normalizeText(item.text)}"

/** The live item with the same key as [item], or `null`. */
fun findDuplicate(items: List<PocketItem>, item: PocketItem): PocketItem? {
    val key = dedupeKey(item)
    return items.firstOrNull { !it.isDeleted && dedupeKey(it) == key }
}

/** True for an empty host, localhost, or an IPv4 address: where a globe is better than a letter. */
fun isIpOrLocalHost(host: String?): Boolean {
    val h = (host ?: "").trim()
    if (h.isEmpty()) return true
    if (h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "0.0.0.0") return true
    return IP_HOST.containsMatchIn(h)
}

/** The next folder swatch: the first one no live folder uses, else the list goes round again. Never grey. */
fun nextFolderColor(folders: List<PocketFolder>): String {
    val live = folders.filter { !it.isDeleted }
    for (c in PALETTE_WITHOUT_GREY) {
        if (live.none { it.color == c }) return c
    }
    return PALETTE_WITHOUT_GREY[live.size % PALETTE_WITHOUT_GREY.size]
}

/** Items grouped by the page they were saved from. Items with no page are kept apart. */
fun groupByPage(items: List<PocketItem>): PageGroups {
    val pages = LinkedHashMap<String, MutableList<PocketItem>>()
    val ungrouped = mutableListOf<PocketItem>()
    for (item in items) {
        if (item.isDeleted) continue
        if (item.sourceUrl.isEmpty()) {
            ungrouped += item
            continue
        }
        pages.getOrPut(item.sourceUrl) { mutableListOf() } += item
    }
    val list = pages.map { (url, group) ->
        PageGroup(
            pageUrl = url,
            title = group.firstOrNull { it.title.isNotEmpty() }?.title.orEmpty(),
            items = group.sortedByDescending { it.updatedAt },
            latest = group.maxOf { it.updatedAt },
        )
    }.sortedByDescending { it.latest }
    return PageGroups(list, ungrouped, list.size >= 2)
}

/** The date of a save for the details block, such as "Tue, 17 Nov · 09:12", in [zone]. */
fun formatSavedDate(ts: Long, zone: ZoneId): String {
    val d = Instant.ofEpochMilli(ts).atZone(zone)
    val weekday = d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US)
    val month = d.month.getDisplayName(TextStyle.SHORT, Locale.US)
    val time = String.format(Locale.US, "%02d:%02d", d.hour, d.minute)
    return "$weekday, ${d.dayOfMonth} $month · $time"
}

/** A long text with "…" in its middle, at most [max] characters. */
fun middleEllipsis(str: String?, max: Int = 40): String {
    val s = str ?: ""
    if (s.length <= max) return s
    val head = ceil((max - 1) / 2.0).toInt()
    val tail = floor((max - 1) / 2.0).toInt()
    return slice(s, 0, head) + "\u2026" + slice(s, s.length - tail, s.length)
}

/** The language of a code text, for its header. "Code" when nothing says which. */
fun detectLanguage(text: String?): String {
    val t = (text ?: "").trim()
    if (t.isEmpty()) return "Code"
    val first = t.split("\n")[0].trim()
    if (HTML_TAG.containsMatchIn(t)) return "HTML"
    if (JSON_START.containsMatchIn(t) && COLON.containsMatchIn(t)) return "JSON"
    if (C_START.containsMatchIn(first)) return "C++"
    if (PY_START.containsMatchIn(first)) return "Python"
    if (JAVA_START.containsMatchIn(first)) return "Java"
    if (JS_WORDS.containsMatchIn(t)) return "JavaScript"
    return "Code"
}

/** True when a live folder already has [name], in any case. [exceptId] is not counted. */
fun folderNameTaken(folders: List<PocketFolder>, name: String?, exceptId: String? = null): Boolean {
    val n = (name ?: "").trim().lowercase()
    if (n.isEmpty()) return false
    return folders.any { !it.isDeleted && it.id != exceptId && it.name.trim().lowercase() == n }
}

/** The site name of an address: lower case, without "www.". Empty when it is no address. */
fun hostFromUrl(url: String): String {
    val candidate = if (url.startsWith("http")) url else "https://$url"
    val p = parseUrl(candidate) ?: return ""
    if (p.host.isEmpty()) return ""
    return p.host.replace(WWW_PREFIX, "")
}

/** A muted hue from the hash of a host, for its letter tile. */
fun hostHueColor(str: String?): String {
    var h = 0
    for (ch in (str ?: "")) h = (h * 31 + ch.code) % 360
    return "hsl($h, 42%, 40%)"
}

/** Live items whose text, title, host or folder name contain [query], in any case. */
fun searchItems(items: List<PocketItem>, folders: List<PocketFolder>, query: String?): List<PocketItem> {
    val alive = items.filter { !it.isDeleted }
    val q = (query ?: "").trim().lowercase()
    if (q.isEmpty()) return alive
    val folderNames = folders.associate { it.id to it.name.lowercase() }
    return alive.filter { item ->
        val haystack = listOf(item.text, item.title, item.host) + item.folderIds.map { folderNames[it].orEmpty() }
        haystack.joinToString(" ").lowercase().contains(q)
    }
}

/** Items grouped by website, the newest website first. */
fun groupBySite(items: List<PocketItem>): List<SiteGroup> {
    val groups = LinkedHashMap<String, MutableList<PocketItem>>()
    for (item in items) {
        if (item.isDeleted) continue
        groups.getOrPut(item.host) { mutableListOf() } += item
    }
    return groups.map { (host, group) ->
        SiteGroup(host, group.sortedByDescending { it.updatedAt }, group.maxOf { it.updatedAt })
    }.sortedByDescending { it.latest }
}

/** "today", "yesterday", "week" (earlier this week) or "earlier", counted in whole days in [zone]. */
fun timeBucket(ts: Long, now: Long, zone: ZoneId): String {
    val startOfToday = startOfDay(now, zone)
    val startOfThatDay = startOfDay(ts, zone)
    val dayDiff = Math.round((startOfToday - startOfThatDay).toDouble() / DAY_MS)
    return when {
        dayDiff <= 0 -> "today"
        dayDiff == 1L -> "yesterday"
        dayDiff < 7 -> "week"
        else -> "earlier"
    }
}

/**
 * Two copies merged: per id the newer one wins, a deleted one beats an edit at the same time,
 * tombstones older than 30 days are dropped, and a folder that is gone leaves its items.
 */
fun mergeStates(local: PocketSnapshot?, remote: PocketSnapshot?, now: Long): PocketSnapshot {
    val l = local ?: PocketSnapshot.EMPTY
    val r = remote ?: PocketSnapshot.EMPTY

    val mergedItems = LinkedHashMap<String, PocketItem>()
    for (item in l.items + r.items) {
        val prev = mergedItems[item.id]
        if (prev == null || winsItem(item, prev)) mergedItems[item.id] = item
    }
    val mergedFolders = LinkedHashMap<String, PocketFolder>()
    for (folder in l.folders + r.folders) {
        val prev = mergedFolders[folder.id]
        if (prev == null || winsFolder(folder, prev)) mergedFolders[folder.id] = folder
    }

    val aliveFolderIds = mergedFolders.values.filter { !it.isDeleted }.map { it.id }.toSet()
    val items = mergedItems.values
        .filterNot { it.isDeleted && now - it.deletedAt!! > TOMBSTONE_TTL_MS }
        .map { item ->
            val kept = item.folderIds.filter { it in aliveFolderIds }
            if (kept.size == item.folderIds.size) item else item.copy(folderIds = kept)
        }
        .sortedByDescending { it.updatedAt }
    val folders = mergedFolders.values
        .filterNot { it.isDeleted && now - it.deletedAt!! > TOMBSTONE_TTL_MS }
        .sortedBy { it.order }
    return PocketSnapshot(items, folders)
}

/** A list from an import file: bad records are dropped and text and names are cut to their limits. */
fun sanitizeImport(data: JsonElement?, now: Long): PocketSnapshot {
    val obj = data as? JsonObject ?: return PocketSnapshot.EMPTY
    val rawItems = obj["items"] as? JsonArray ?: JsonArray(emptyList())
    val rawFolders = obj["folders"] as? JsonArray ?: JsonArray(emptyList())

    val items = mutableListOf<PocketItem>()
    for (raw in rawItems) {
        val o = raw as? JsonObject ?: continue
        val given = o.str("id") ?: continue
        val text = o.str("text") ?: continue
        val kind = o.str("kind") ?: continue
        if (kind !in VALID_KINDS) continue
        // These ids are not free: a new one from the content keeps a second import from doubling it.
        val id = given.takeUnless { it in RESERVED_IDS } ?: "imp-${"$kind\u0000$text".hashCode().toUInt()}"
        items += PocketItem(
            id = id,
            kind = kind,
            text = text.take(MAX_TEXT_LENGTH),
            title = o.str("title") ?: "",
            host = o.str("host") ?: "",
            sourceUrl = o.str("sourceUrl") ?: "",
            favicon = o.str("favicon") ?: "",
            folderIds = (o["folderIds"] as? JsonArray).orEmpty().mapNotNull { it.stringOrNull() },
            createdAt = jsNumber(o["createdAt"]).orElse(now),
            updatedAt = jsNumber(o["updatedAt"]).orElse(now),
            deletedAt = nullableNumber(o["deletedAt"]),
            json = JsonObject(emptyMap()),
        )
    }

    val folders = mutableListOf<PocketFolder>()
    for (raw in rawFolders) {
        val o = raw as? JsonObject ?: continue
        val id = o.str("id")?.takeUnless { it in RESERVED_IDS } ?: continue
        val name = o.str("name") ?: continue
        folders += PocketFolder(
            id = id,
            name = name.take(MAX_FOLDER_NAME_LENGTH),
            color = o.str("color") ?: "slate",
            order = jsNumber(o["order"]).let { if (it.isNaN() || it == 0.0) 0L else it.toLong() },
            createdAt = jsNumber(o["createdAt"]).orElse(now),
            updatedAt = jsNumber(o["updatedAt"]).orElse(now),
            deletedAt = nullableNumber(o["deletedAt"]),
            json = JsonObject(emptyMap()),
        )
    }
    return PocketSnapshot(items, folders)
}

// --- helpers -----------------------------------------------------------------------------------

private class UrlParts(
    val scheme: String,
    val userinfo: String?,
    val host: String,
    val port: String,
    val path: String,
    val query: String?,
    val fragment: String?,
)

/** A browser reads a backslash in an http or https address as a slash, up to the query or fragment. */
private fun slashes(text: String): String {
    val scheme = text.substringBefore(':').lowercase()
    if (scheme != "http" && scheme != "https") return text
    val end = text.indexOfFirst { it == '?' || it == '#' }.let { if (it < 0) text.length else it }
    return text.substring(0, end).replace('\\', '/') + text.substring(end)
}

private fun parseUrl(text: String): UrlParts? {
    val m = URL_PARTS.find(slashes(text)) ?: return null
    val scheme = m.groupValues[1].lowercase()
    val authority = m.groups[2]?.value
    val hostPort: String
    var userinfo: String? = null
    if (authority != null) {
        hostPort = if (authority.contains("@")) {
            userinfo = authority.substringBeforeLast("@")
            authority.substringAfterLast("@")
        } else {
            authority
        }
    } else {
        hostPort = ""
    }
    val host: String
    val port: String
    if (hostPort.startsWith("[")) {
        val close = hostPort.indexOf(']')
        host = if (close < 0) hostPort else hostPort.substring(0, close + 1)
        port = if (close >= 0 && hostPort.length > close + 2 && hostPort[close + 1] == ':') hostPort.substring(close + 2) else ""
    } else {
        host = hostPort.substringBefore(":")
        port = if (hostPort.contains(":")) hostPort.substringAfter(":") else ""
    }
    return UrlParts(
        scheme = scheme,
        userinfo = userinfo,
        host = host.lowercase(),
        port = port,
        path = m.groupValues[3],
        query = m.groups[4]?.value,
        fragment = m.groups[5]?.value,
    )
}

private fun defaultPort(scheme: String): String = when (scheme) {
    "http" -> "80"
    "https" -> "443"
    else -> ""
}

/** The decoded value of a form field: plus is a space, %XX is a byte. */
private fun formDecode(raw: String): String {
    val bytes = java.io.ByteArrayOutputStream()
    var i = 0
    while (i < raw.length) {
        val c = raw[i]
        when {
            c == '+' -> bytes.write(' '.code)
            c == '%' && i + 2 < raw.length && raw.substring(i + 1, i + 3).all { it.isHexDigit() } -> {
                bytes.write(raw.substring(i + 1, i + 3).toInt(16))
                i += 2
            }
            else -> bytes.write(c.toString().toByteArray(Charsets.UTF_8))
        }
        i++
    }
    return bytes.toString(Charsets.UTF_8)
}

/** The form encoding of a field: letters, digits and *-._ stay, a space is a plus, the rest is %XX. */
private fun formEncode(value: String): String {
    val sb = StringBuilder()
    for (b in value.toByteArray(Charsets.UTF_8)) {
        val c = (b.toInt() and 0xff).toChar()
        when {
            c in 'a'..'z' || c in 'A'..'Z' || c in '0'..'9' || c in "*-._" -> sb.append(c)
            c == ' ' -> sb.append('+')
            else -> sb.append('%').append(String.format(Locale.US, "%02X", b.toInt() and 0xff))
        }
    }
    return sb.toString()
}

private fun Char.isHexDigit(): Boolean = this in '0'..'9' || this in 'a'..'f' || this in 'A'..'F'

private fun winsItem(a: PocketItem, b: PocketItem): Boolean =
    if (a.updatedAt != b.updatedAt) a.updatedAt > b.updatedAt else a.isDeleted && !b.isDeleted

private fun winsFolder(a: PocketFolder, b: PocketFolder): Boolean =
    if (a.updatedAt != b.updatedAt) a.updatedAt > b.updatedAt else a.isDeleted && !b.isDeleted

private fun startOfDay(ms: Long, zone: ZoneId): Long =
    LocalDate.from(Instant.ofEpochMilli(ms).atZone(zone)).atStartOfDay(zone).toInstant().toEpochMilli()

/** A substring with the ends clamped, as JavaScript's slice clamps them. */
private fun slice(s: String, from: Int, to: Int = s.length): String {
    val a = from.coerceIn(0, s.length)
    val b = to.coerceIn(0, s.length)
    return if (a >= b) "" else s.substring(a, b)
}

private fun JsonObject.str(field: String): String? = this[field]?.stringOrNull()

/** JavaScript's Number(): `null` is 0, a missing value is NaN, text is read as a number. */
internal fun jsNumber(e: JsonElement?): Double {
    if (e == null) return Double.NaN
    if (e is JsonNull) return 0.0
    val p = e as? JsonPrimitive ?: return Double.NaN
    if (p.isString) {
        val t = p.content.trim()
        return if (t.isEmpty()) 0.0 else t.toDoubleOrNull() ?: Double.NaN
    }
    if (p.content == "true") return 1.0
    if (p.content == "false") return 0.0
    return p.content.toDoubleOrNull() ?: Double.NaN
}

/** `Number(x) || now`: a missing, zero or unreadable time is the clock. */
private fun Double.orElse(now: Long): Long = if (isNaN() || this == 0.0) now else toLong()

/** `x == null ? null : Number(x)`. */
private fun nullableNumber(e: JsonElement?): Long? =
    if (e == null || e is JsonNull) null else jsNumber(e).let { if (it.isNaN()) 0L else it.toLong() }
