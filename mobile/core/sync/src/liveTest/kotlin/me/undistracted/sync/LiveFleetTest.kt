package me.undistracted.sync

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.fail
import org.junit.Test
import kotlin.random.Random

private const val T0 = 1_796_083_200_000L
private const val HOUR = 3_600_000L
private const val DAY = 24 * HOUR
private const val STEPS = 60

private fun js(value: Any?): JsonElement = when (value) {
    null -> JsonNull
    is JsonElement -> value
    is String -> JsonPrimitive(value)
    is Number -> JsonPrimitive(value)
    is Boolean -> JsonPrimitive(value)
    is Map<*, *> -> JsonObject(value.entries.associate { it.key as String to js(it.value) })
    is List<*> -> JsonArray(value.map(::js))
    else -> error("no JSON for $value")
}

private fun obj(vararg pairs: Pair<String, Any?>) = js(mapOf(*pairs)) as JsonObject

private val JsonElement?.string: String? get() = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

/** The bun process that holds the extension devices of one seed. */
private class Extension(repo: String, val drive: MemoryDrive) : AutoCloseable {
    private val process = ProcessBuilder("bun", "$repo/mobile/tools/js-device.mjs")
        .redirectError(ProcessBuilder.Redirect.INHERIT)
        .start()
    private val out = process.outputStream.bufferedWriter()
    private val input = process.inputStream.bufferedReader()

    private fun write(e: JsonObject) {
        out.write(JsJson.write(e))
        out.write("\n")
        out.flush()
    }

    suspend fun command(cmd: String, dev: String, now: Long, vararg args: Pair<String, Any?>): JsonObject {
        write(obj("cmd" to cmd, "dev" to dev, "now" to now, *args))
        while (true) {
            val line = input.readLine() ?: error("js-device.mjs stopped")
            val message = JsJson.parse(line) as JsonObject
            message["done"]?.let { return it as JsonObject }
            write(answer(message))
        }
    }

    private suspend fun answer(m: JsonObject): JsonObject = try {
        val id = m["id"].string.orEmpty()
        val text = m["text"].string.orEmpty()
        obj(
            "ok" to when (val call = m["call"].string) {
                "list" -> drive.list().map { mapOf("id" to it.id, "name" to it.name, "md5" to it.md5, "at" to it.at) }
                "read" -> drive.read(id)
                "create" -> drive.create(m["name"].string!!, text).let { mapOf("id" to it.id, "md5" to it.md5) }
                "update" -> drive.update(id, text)?.let { mapOf("id" to it.id, "md5" to it.md5) }
                "remove" -> drive.remove(id)
                else -> error("unknown call $call")
            }.takeIf { it != Unit },
        )
    } catch (e: SyncError) {
        obj("error" to e.code)
    }

    override fun close() {
        out.close()
        process.destroy()
    }
}

/** What an edit did, for the checks at the end. */
private class Made(val gone: String? = null, val goneText: String? = null)

private sealed class Peer(val name: String) {
    abstract var joined: Boolean
}

private class Js(name: String, var skew: Long) : Peer(name) {
    override var joined = false
}

private class Kt(name: String, val phone: Phone) : Peer(name) {
    override var joined
        get() = phone.store.state.joined
        set(_) = Unit
}

/** One change, the way either kind of device can make it. */
private data class Edit(val kind: String, val args: Map<String, Any?>) {
    val json get() = js(mapOf("kind" to kind) + args)
    operator fun get(key: String) = args[key]
    override fun toString() = JsJson.write(json)
}

private val LISTS = listOf("ev", "bm", "cd", "bd", "tk", "rt", "pi", "pf", "sb", "x")
private val NEWEST_FIRST = setOf("bm", "tk", "pi", "x")

private class Fleet(val seed: Long, repo: String) : AutoCloseable {
    val random = Random(seed)
    var clock = T0
    val drive = MemoryDrive { clock }
    val extension = Extension(repo, drive)
    val log = mutableListOf<String>()
    val peers = mutableListOf<Peer>()
    private var ids = 0
    private var n = 0

    /** Content paths that were added, with the unknown field each was made with. */
    val added = LinkedHashMap<String, String?>()
    val removed = mutableSetOf<String>()
    val typed = mutableListOf<String>()
    val removedTexts = mutableListOf<String>()

    private fun newId() = "k${seed}x${++ids}"
    private fun skew() = random.nextLong(-3 * DAY, 3 * DAY)
    private fun <T> pick(list: List<T>) = list[random.nextInt(list.size)]

    suspend fun start() {
        for (name in listOf("a", "b")) {
            val js = Js(name, skew())
            extension.command("new", name, clock, "profile" to mapOf("name" to "Personal", "color" to "Rose", "icon" to "lotus"))
            extension.command("clock", name, clock, "skew" to js.skew)
            peers += js
        }
        for (name in listOf("c", "d")) peers += Kt(name, Phone(drive, { clock }, ::newId).also { it.skew = skew() })
    }

    private fun widgetOf(table: String) = if (table == "x") "expense" else null

    private fun edit(peer: Peer): Edit {
        n += 1
        val table = pick(LISTS)
        val list = mapOf("table" to table, "widget" to widgetOf(table))
        return when (random.nextInt(18)) {
            0 -> Edit("setting", mapOf("field" to pick(listOf("accent", "mode", "clockFormat", "zzNew")), "value" to pick(listOf("x", "y", "z"))))
            1 -> Edit("setting", mapOf("field" to "focusPanels", "part" to pick(listOf("stock", "event", "zz")), "value" to random.nextBoolean()))
            2 -> Edit("widgetSetting", mapOf("widget" to pick(listOf("expense", "stock_1_abcd")), "field" to pick(listOf("currency", "zzNew")), "value" to "v$n"))
            3 -> pick(listOf("expense", "notes", "clock")).let { id ->
                Edit("instance", mapOf("id" to id, "item" to if (random.nextInt(3) == 0) null else mapOf("id" to id, "type" to id)))
            }
            4 -> Edit("layout", mapOf("size" to pick(listOf("lg", "sm")), "value" to listOf(mapOf("i" to "a", "x" to random.nextInt(9), "y" to 0, "w" to 1, "h" to 1))))
            5 -> Edit("plain", mapOf("key" to pick(listOf("fm_search_engine", "countdown_pinned_countdown")), "value" to "v$n"))
            6 -> Edit("profile", mapOf("field" to "name", "value" to "Name $n"))
            7 -> Edit("pref", mapOf("table" to pick(listOf("pm", "sm")), "field" to pick(listOf("sort", "zzNew")), "value" to "v$n"))
            8, 9, 10 -> {
                // Ids are numbers in some lists, text in others, and some need encoding.
                val item = when (table) {
                    "bm" -> mapOf("url" to "https://example.com/$n?a=1&b=क ($n)", "title" to "t$n", "zz" to "u$n")
                    "pi", "pf", "sb" -> mapOf("id" to "p ${n}_é", "title" to "t$n", "updatedAt" to clock, "zz" to "u$n")
                    else -> mapOf("id" to n, "title" to "t$n", "amount" to 12.5, "zz" to "u$n")
                }
                Edit("add", list + ("item" to item) + ("front" to (table in NEWEST_FIRST)))
            }
            11 -> Edit("change", list + ("pick" to random.nextInt(100)) + ("patch" to mapOf("title" to "changed $n")))
            12 -> Edit("drop", list + ("pick" to random.nextInt(100)))
            13 -> Edit("reverse", list)
            14, 15, 16 -> {
                // Before its first sync a device writes notes of its own, as a fresh install does.
                val id = if (peer.joined) pick(listOf("n1", "n2", "n3")) else "${peer.name}-n"
                Edit("type", mapOf("widget" to "notes", "id" to id, "add" to "${peer.name} t$n;"))
            }
            else -> Edit("dropNote", mapOf("widget" to "notes", "pick" to random.nextInt(100)))
        }
    }

    private fun pathOf(e: Edit, id: String) =
        if (e["table"] == "x") Paths.of("x", e["widget"] as String, id) else Paths.of(e["table"] as String, id)

    private fun record(e: Edit, made: Made) {
        when (e.kind) {
            "add" -> {
                val item = e["item"] as Map<*, *>
                added[pathOf(e, (item["url"] ?: item["id"]).toString())] = item["zz"] as String
            }
            "drop" -> made.gone?.let { removed += pathOf(e, it) }
            "type" -> typed += e["add"] as String
            "dropNote" -> made.goneText?.let { removedTexts += it }
        }
    }

    private fun made(done: JsonObject) = Made(done["gone"].string, done["text"].string)

    suspend fun make(peer: Peer, e: Edit) {
        log += "${peer.name} $e"
        val made = when (peer) {
            is Js -> made(extension.command("edit", peer.name, clock, "edit" to e.json).also { check(it["error"] == null) { "$it" } })
            is Kt -> onPhone(peer.phone, e)
        }
        record(e, made)
    }

    private suspend fun onPhone(phone: Phone, e: Edit): Made {
        val table = e["table"] as String?
        val at = if (table == "x") Paths.of("x", e["widget"] as String) else table
        fun order() = Merge.orderedIds(phone.regs, at!!, table in NEWEST_FIRST)
        fun notes() = phone.regs.filter { (path, reg) ->
            path.startsWith("n/notes/") && Merge.isNotePath(path) && Merge.isLive(path, reg)
        }.keys.sorted()
        when (e.kind) {
            "setting" -> {
                val path = listOfNotNull("s", e["field"] as String, e["part"] as String?).joinToString("/")
                phone.put(path, js(e["value"]))
            }
            "widgetSetting" -> phone.put("ws/${e["widget"]}/${e["field"]}", js(e["value"]))
            "instance" -> {
                val path = "w/${e["id"]}"
                e["item"]?.let { phone.put(path, js(it)) } ?: phone.remove(path)
            }
            "layout" -> phone.put("l/${e["size"]}", js(e["value"]))
            "plain" -> phone.put("k/${e["key"]}", js(e["value"]))
            "profile" -> phone.put("p/${e["field"]}", js(e["value"]))
            "pref" -> phone.put("${e["table"]}/${e["field"]}", js(e["value"]))
            "add" -> {
                val item = e["item"] as Map<*, *>
                phone.put(pathOf(e, (item["url"] ?: item["id"]).toString()), js(item))
            }
            "change", "drop" -> {
                val ids = order()
                if (ids.isEmpty()) return Made()
                val id = ids[(e["pick"] as Int) % ids.size]
                if (e.kind == "drop") {
                    phone.remove("$at/$id")
                    return Made(gone = Paths.decode(id))
                }
                val patch = js(e["patch"]) as JsonObject
                phone.put("$at/$id", JsonObject((phone.value("$at/$id") as JsonObject) + patch))
            }
            "reverse" -> orderPut(phone.regs, at!!, order().asReversed(), table in NEWEST_FIRST)?.let { phone.edit(it) }
            "type" -> {
                val path = Paths.of("n", "notes", e["id"] as String)
                val before = phone.value(path) as? JsonObject ?: JsonObject(emptyMap())
                val text = before["text"].string.orEmpty() + e["add"]
                phone.put(path, JsonObject(before + obj("id" to e["id"], "text" to text, "updatedAt" to clock + phone.skew)))
            }
            "dropNote" -> {
                val paths = notes()
                if (paths.size < 2) return Made()
                val path = paths[(e["pick"] as Int) % paths.size]
                val text = (phone.value(path) as JsonObject)["text"].string
                phone.remove(path)
                return Made(goneText = text)
            }
        }
        return Made()
    }

    /** A table only a newer phone knows. */
    private suspend fun unknownTable(peer: Kt) {
        n += 1
        val path = Paths.of("m", "test", "$n")
        log += "${peer.name} new table $path"
        peer.phone.put(path, obj("id" to n, "zz" to "u$n"))
        added[path] = "u$n"
    }

    /** @return did the round finish? */
    suspend fun sync(peer: Peer, during: Edit? = null): Boolean {
        log += "${peer.name} sync" + if (during == null) "" else " while $during"
        when (peer) {
            is Js -> {
                val done = extension.command("sync", peer.name, clock, "during" to during?.json)
                peer.joined = done["joined"].string.toBoolean()
                val made = done["made"] as? JsonObject ?: error("sync: $done")
                // The edit happened only if the round got as far as reading storage.
                if (during != null && made.isNotEmpty() || during != null && during.kind !in setOf("drop", "dropNote") && done["error"] == null) {
                    record(during, made(made))
                }
                val error = done["error"].string ?: return true
                check(error == "offline") { error }
                log += "  offline"
                return false
            }
            is Kt -> {
                if (during != null) {
                    drive.during = { call ->
                        if (call != "list") {
                            drive.during = {}
                            record(during, onPhone(peer.phone, during))
                        }
                    }
                }
                return try {
                    peer.phone.sync()
                    true
                } catch (e: SyncError) {
                    check(e.code == "offline") { e.code }
                    log += "  offline"
                    false
                } finally {
                    drive.during = {}
                }
            }
        }
    }

    /** A browser or a phone is copied after it synced. The copy finds out at its first round. */
    private suspend fun clone(source: Peer) {
        val copy = "${source.name}2"
        suspend fun changeAndSync() {
            make(source, Edit("setting", mapOf("field" to "accent", "value" to "copy ${++n}")))
            check(sync(source))
        }
        drive.fail = { false }
        drive.lose = { false }
        changeAndSync()
        log += "clone ${source.name} to $copy"
        val twin = when (source) {
            is Js -> Js(copy, source.skew).also {
                extension.command("clone", copy, clock, "from" to source.name)
                it.joined = true
            }
            is Kt -> Kt(copy, Phone(drive, { clock }, ::newId).also {
                it.store.state = source.phone.store.state
                it.skew = source.phone.skew
            })
        }
        changeAndSync()
        check(sync(twin))
        peers += twin
        badConnection()
    }

    private fun badConnection() {
        drive.fail = { random.nextInt(100) < 7 }
        drive.lose = { random.nextInt(100) < 10 }
    }

    suspend fun run() {
        start()
        badConnection()
        var cloned = false
        repeat(STEPS) {
            clock += if (random.nextInt(20) == 0) random.nextLong(HOUR, DAY) else random.nextLong(1, 5000)
            val peer = pick(peers)
            val roll = random.nextInt(100)
            when {
                roll < 50 -> make(peer, edit(peer))
                roll < 54 && peer is Kt -> unknownTable(peer)
                roll < 57 -> {
                    val skew = skew()
                    log += "${peer.name} clock off by $skew"
                    when (peer) {
                        is Js -> {
                            peer.skew = skew
                            extension.command("clock", peer.name, clock, "skew" to skew)
                        }
                        is Kt -> peer.phone.skew = skew
                    }
                }
                roll < 61 && !cloned && peer.joined -> {
                    cloned = true
                    clone(peer)
                }
                else -> sync(peer, if (random.nextInt(5) == 0) edit(peer) else null)
            }
        }
        settle()
        checkAll()
    }

    private suspend fun settle() {
        log += "settle"
        drive.fail = { false }
        drive.lose = { false }
        repeat(12) { round ->
            val before = drive.writes
            for (peer in peers) {
                clock += 1000
                check(sync(peer))
            }
            if (round > 0 && drive.writes == before) return
        }
        error("the fleet never goes quiet")
    }

    private suspend fun registers(peer: Peer): Regs = when (peer) {
        is Js -> (extension.command("dump", peer.name, clock)["regs"] as JsonObject).mapValues { Reg(it.value as JsonArray) }
        is Kt -> peer.phone.regs
    }

    private suspend fun checkAll() {
        val all = peers.associate { it.name to registers(it) }
        val (firstName, first) = all.entries.first()
        fun text(reg: Reg?) = reg?.let { JsJson.write(it.raw) }
        for ((name, regs) in all) {
            val differ = (first.keys + regs.keys).filter { text(first[it]) != text(regs[it]) }
            check(differ.isEmpty()) {
                "registers differ between $firstName and $name: " +
                    differ.take(5).joinToString { "$it ${text(first[it])} | ${text(regs[it])}" }
            }
        }
        for ((path, field) in added) {
            if (path in removed) continue
            val reg = first[path]
            check(Merge.isLive(path, reg)) { "$path was added and is gone: ${text(reg)}" }
            check((reg!!.value as JsonObject)["zz"].string == field) { "$path lost its unknown field: ${text(reg)}" }
        }
        val notes = first.filter { Merge.isNotePath(it.key) && Merge.isLive(it.key, it.value) }
            .values.map { (it.value as JsonObject)["text"].string.orEmpty() }
        for (words in typed) {
            check(notes.any { words in it } || removedTexts.any { words in it }) { "the typed \"$words\" is in no note" }
        }
    }

    override fun close() = extension.close()
}

class LiveFleetTest {
    @Test
    fun extensionAndPhoneNeverLoseEachOthersData() = runBlocking {
        val repo = System.getProperty("repo")
        val one = System.getProperty("seed")?.toLong()
        val seeds = one?.let { listOf(it) } ?: (1L..System.getProperty("seeds").toLong()).toList()
        val failed = mutableListOf<String>()
        for (seed in seeds) {
            Fleet(seed, repo).use { fleet ->
                try {
                    fleet.run()
                } catch (e: IllegalStateException) {
                    failed += "seed $seed: ${e.message}\n" + fleet.log.joinToString("\n")
                }
            }
        }
        if (failed.isNotEmpty()) {
            fail(
                "${failed.size} of ${seeds.size} seeds failed, run one alone with -Pseed=<n>\n" +
                    "Failing: ${failed.joinToString { it.substringBefore(':').removePrefix("seed ") }}\n\n" +
                    failed.first(),
            )
        }
    }
}
