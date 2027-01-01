package me.undistracted.model.pocket

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Test

/** Every function of app/widgets/pocket/utils.js, on the cases made by mobile/tools/fixtures/pocket.mjs. */
class PocketFixtureTest {
    private fun str(c: Fixtures.Case, i: Int) = c.args[i].jsonPrimitive.content

    /** A string argument, or `null` when the JS had null or nothing there. */
    private fun optStr(c: Fixtures.Case, i: Int): String? = (c.args.getOrNull(i) as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun item(c: Fixtures.Case, i: Int) = PocketItem.read(c.args[i].jsonObject)!!

    private fun items(c: Fixtures.Case, i: Int) = c.args[i].jsonArray.map { PocketItem.read(it.jsonObject)!! }

    private fun folders(c: Fixtures.Case, i: Int) = c.args[i].jsonArray.map { PocketFolder.read(it.jsonObject)!! }

    private fun snapshot(c: Fixtures.Case, i: Int): PocketSnapshot? = (c.args.getOrNull(i) as? JsonObject)?.let { o ->
        PocketSnapshot(
            items = (o["items"] as JsonArray).map { PocketItem.read(it.jsonObject)!! },
            folders = (o["folders"] as JsonArray).map { PocketFolder.read(it.jsonObject)!! },
        )
    }

    private fun itemsJson(list: List<PocketItem>) = JsonArray(list.map { it.toJson() })

    private fun snapshotJson(s: PocketSnapshot) = JsonObject(
        mapOf("items" to itemsJson(s.items), "folders" to JsonArray(s.folders.map { it.toJson() })),
    )

    private fun bool(b: Boolean) = JsonPrimitive(b)

    private fun text(s: String) = JsonPrimitive(s)

    @Test
    fun codeLikeness() = Fixtures.run("pocket", "codeLikeness") { c -> JsonPrimitive(codeLikeness(str(c, 0))) }

    @Test
    fun isSingleHttpUrl() = Fixtures.run("pocket", "isSingleHttpUrl") { c -> bool(isSingleHttpUrl(str(c, 0))) }

    @Test
    fun classifyKind() = Fixtures.run("pocket", "classifyKind") { c ->
        val ctx = c.args[1].jsonObject
        fun flag(k: String) = (ctx[k] as? JsonPrimitive)?.booleanOrNull == true
        text(
            classifyKind(
                str(c, 0),
                KindContext(flag("fromLink"), flag("fromPage"), flag("codeContext")),
            ),
        )
    }

    @Test
    fun cleanUrl() = Fixtures.run("pocket", "cleanUrl") { c -> text(cleanUrl(str(c, 0))) }

    @Test
    fun cleanText() = Fixtures.run("pocket", "cleanText") { c ->
        val r = cleanText(str(c, 0))
        JsonObject(mapOf("text" to text(r.text), "truncated" to bool(r.truncated)))
    }

    @Test
    fun normalizeText() = Fixtures.run("pocket", "normalizeText") { c -> text(normalizeText(str(c, 0))) }

    @Test
    fun dedupeKey() = Fixtures.run("pocket", "dedupeKey") { c -> text(dedupeKey(item(c, 0))) }

    @Test
    fun findDuplicate() = Fixtures.run("pocket", "findDuplicate") { c ->
        findDuplicate(items(c, 0), item(c, 1))?.toJson() ?: JsonNull
    }

    @Test
    fun isIpOrLocalHost() = Fixtures.run("pocket", "isIpOrLocalHost") { c -> bool(isIpOrLocalHost(optStr(c, 0))) }

    @Test
    fun nextFolderColor() = Fixtures.run("pocket", "nextFolderColor") { c -> text(nextFolderColor(folders(c, 0))) }

    @Test
    fun groupByPage() = Fixtures.run("pocket", "groupByPage") { c ->
        val r = groupByPage(items(c, 0))
        JsonObject(
            mapOf(
                "pages" to JsonArray(
                    r.pages.map {
                        JsonObject(
                            mapOf(
                                "pageUrl" to text(it.pageUrl),
                                "title" to text(it.title),
                                "items" to itemsJson(it.items),
                                "latest" to JsonPrimitive(it.latest),
                            ),
                        )
                    },
                ),
                "ungrouped" to itemsJson(r.ungrouped),
                "multiPage" to bool(r.multiPage),
            ),
        )
    }

    @Test
    fun formatSavedDate() = Fixtures.run("pocket", "formatSavedDate") { c -> text(formatSavedDate(c.args[0].jsonPrimitive.content.toLong(), c.zone)) }

    @Test
    fun middleEllipsis() = Fixtures.run("pocket", "middleEllipsis") { c ->
        val max = (c.args.getOrNull(1) as? JsonPrimitive)?.intOrNull ?: 40
        text(middleEllipsis(optStr(c, 0), max))
    }

    @Test
    fun detectLanguage() = Fixtures.run("pocket", "detectLanguage") { c -> text(detectLanguage(optStr(c, 0))) }

    @Test
    fun folderNameTaken() = Fixtures.run("pocket", "folderNameTaken") { c ->
        bool(folderNameTaken(folders(c, 0), optStr(c, 1), optStr(c, 2)))
    }

    @Test
    fun hostFromUrl() = Fixtures.run("pocket", "hostFromUrl") { c -> text(hostFromUrl(str(c, 0))) }

    @Test
    fun hostHueColor() = Fixtures.run("pocket", "hostHueColor") { c -> text(hostHueColor(str(c, 0))) }

    @Test
    fun searchItems() = Fixtures.run("pocket", "searchItems") { c ->
        itemsJson(searchItems(items(c, 0), folders(c, 1), optStr(c, 2)))
    }

    @Test
    fun groupBySite() = Fixtures.run("pocket", "groupBySite") { c ->
        JsonArray(
            groupBySite(items(c, 0)).map {
                JsonObject(mapOf("host" to text(it.host), "items" to itemsJson(it.items), "latest" to JsonPrimitive(it.latest)))
            },
        )
    }

    @Test
    fun timeBucket() = Fixtures.run("pocket", "timeBucket") { c -> text(timeBucket(c.args[0].jsonPrimitive.content.toLong(), c.now, c.zone)) }

    @Test
    fun mergeStates() = Fixtures.run("pocket", "mergeStates") { c ->
        snapshotJson(mergeStates(snapshot(c, 0), snapshot(c, 1), c.now))
    }

    @Test
    fun sanitizeImport() = Fixtures.run("pocket", "sanitizeImport") { c ->
        snapshotJson(sanitizeImport(c.args.getOrNull(0), c.now))
    }
}
