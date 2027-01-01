package me.undistracted.sync

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val T0 = 1_796_083_200_000L
private const val DAY = 86_400_000L

private fun json(text: String): JsonElement = JsJson.parse(text)
private fun str(s: String) = kotlinx.serialization.json.JsonPrimitive(s)
private fun note(text: String, id: String = "n1") = json("""{"id":"$id","text":"$text","updatedAt":5}""")

class RoundTest {
    private var clock = T0
    private val drive = MemoryDrive { clock }
    private var ids = 0
    private fun phone() = Phone(drive, { clock }) { "k${(++ids).toString(36)}" }

    private fun later(ms: Long = 1000) { clock += ms }

    private suspend fun settle(vararg all: Phone) = repeat(3) {
        for (d in all) { later(); d.sync() }
    }

    private fun Phone.text(path: String) = value(path)?.jsonPrimitive?.content
    private fun Phone.texts() = regs.filter { Merge.isNotePath(it.key) && Merge.isLive(it.key, it.value) }
        .values.map { it.value!!.jsonObject.getValue("text").jsonPrimitive.content }.sorted()

    private fun files() = drive.files.values.map { it.name }.sorted()

    private suspend fun code(block: suspend () -> Unit): String = try {
        block()
        "ok"
    } catch (e: SyncError) {
        e.code
    }

    @Test
    fun bringsAChangeToTheOtherDeviceAndBack() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        settle(a, b)
        assertEquals("Mint", b.text("s/accent"))
        later()
        b.put("s/accent", str("Sky"))
        settle(b, a)
        assertEquals("Sky", a.text("s/accent"))
    }

    @Test
    fun mergesTwoSettingsChangedAtTheSameTime() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        settle(a, b)
        a.put("s/clockFormat", str("12h"))
        b.put("s/mode", str("dark"))
        settle(a, b)
        for (d in listOf(a, b)) {
            assertEquals(listOf("Mint", "12h", "dark"), listOf("s/accent", "s/clockFormat", "s/mode").map { d.text(it) })
        }
    }

    @Test
    fun theFileHasTheShapeOfTheExtension() = runTest {
        val a = phone()
        a.put("tk/1", json("""{"id":1}"""))
        a.sync()
        val file = drive.files.values.single()
        assertEquals("um5.k1.data.json", file.name)
        val nonce = a.store.state.shards.getValue("data").nonce
        assertEquals(
            """{"v":1,"device":"k1","nonce":"$nonce","at":$T0,"regs":{"tk/1":["${Stamps.make(T0, 1, "k1")}",{"id":1}]}}""",
            file.text,
        )
    }

    @Test
    fun nothingNewMakesExactlyOneRequest() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        a.put("tk/1", json("""{"id":1}"""))
        a.put("n/notes/n1", note("hello"))
        settle(a, b)
        drive.calls.clear()
        val result = a.sync()
        assertEquals(listOf("list"), drive.calls)
        assertEquals(RoundResult(emptySet(), 0), result)
    }

    @Test
    fun sendsOnlyThePartThatChanged() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        a.put("n/notes/n1", note("hello"))
        assertEquals(2, a.sync().sent)
        drive.calls.clear()
        a.put("s/accent", str("Sky"))
        assertEquals(1, a.sync().sent)
        assertEquals(1, drive.writes)
    }

    @Test
    fun tellsWhatChanged() = runTest {
        val (a, b) = phone() to phone()
        a.put("tk/1", json("""{"id":1}"""))
        a.sync()
        assertEquals(setOf("tk/1"), b.sync().changed)
        later()
        a.remove("tk/1")
        a.sync()
        assertEquals(setOf("tk/1"), b.sync().changed)
    }

    @Test
    fun removesOnBothSidesAndKeepsItRemoved() = runTest {
        val (a, b) = phone() to phone()
        a.put("tk/1", json("""{"id":1}"""))
        a.put("tk/2", json("""{"id":2}"""))
        settle(a, b)
        b.remove("tk/1")
        settle(b, a, b)
        assertEquals(listOf("2"), Merge.orderedIds(a.regs, "tk", true))
    }

    @Test
    fun aNewerAppVersionStopsBeforeAnyWrite() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        drive.seed("um5.zz.data.json", """{"v":1,"device":"zz","regs":{"tk/1":["${Stamps.make(T0, 1, "zz")}",{"id":1}]}}""")
        drive.seed("um5.zz.setup.json", """{"v":2,"regs":{}}""")
        val before = a.store.state
        assertEquals("newer", code { a.sync() })
        assertEquals(0, drive.writes)
        assertEquals(before, a.store.state)
    }

    @Test
    fun onlyOldFilesIsSaidAndNothingIsWritten() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        for (name in listOf("undistracted-me-sync-v4-settings.json", "undistracted-me-note-abc.json")) drive.seed(name, "{}")
        val before = a.store.state
        assertEquals("legacy_only", code { a.sync() })
        assertEquals(0, drive.writes)
        assertEquals(before, a.store.state)
    }

    @Test
    fun aBrokenFileIsReadAgainNextTime() = runTest {
        val a = phone()
        val id = drive.seed("um5.zz.data.json", """{"v":1,"regs":""")
        a.sync()
        assertTrue(a.store.state.joined)
        assertNull(a.store.state.merged[id])
    }

    @Test
    fun theFirstSyncTakesTheSetupAndAddsWhatWasHere() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        a.put("w/clock", json("""{"id":"clock","type":"clock"}"""))
        a.put("tk/1", json("""{"id":1,"title":"cloud"}"""))
        a.put("p/name", str("Day job"))
        settle(a)

        later()
        val b = phone()
        b.put("s/accent", str("Sky"))
        b.put("s/mode", str("dark"))
        b.put("w/stock", json("""{"id":"stock","type":"stock"}"""))
        b.put("w/notes", json("""{"id":"notes","type":"notes"}"""))
        b.put("ws/notes/size", str("big"))
        b.put("n/notes/here", note("keep me", "here"))
        b.put("tk/2", json("""{"id":2,"updatedAt":7}"""))
        b.sync()

        assertEquals("Mint", b.text("s/accent"))
        assertNull(b.regs["s/mode"])
        assertNull(b.regs["w/stock"])
        assertNull(b.regs["ws/notes/size"])
        assertTrue(Merge.isLive("w/notes", b.regs["w/notes"]))
        assertEquals("Day job", b.text("p/name"))
        assertEquals(Stamps.oldest(b.store.state.device, 7), b.regs.getValue("tk/2").stamp)
        assertEquals(json("{}"), b.regs.getValue("n/notes/here").seen)
        assertEquals("join", b.store.points.single().first)
        assertTrue(Merge.isLive("s/mode", b.store.points.single().second["s/mode"]))

        settle(a, b)
        assertEquals(a.regs, b.regs)
        assertEquals(listOf("keep me"), a.texts())
        assertTrue(a.value("tk/2") != null)
    }

    @Test
    fun aProfileNameChosenOnThePhoneGoesToTheAccount() = runTest {
        val a = phone()
        a.put("p/name", str("Day job"))
        settle(a)
        later()
        val b = phone()
        b.put("p/name", str("Work"))
        settle(b, a)
        assertEquals("Work", a.text("p/name"))
    }

    @Test
    fun theFirstSyncToAnEmptyAccountSendsEverything() = runTest {
        val a = phone()
        a.put("s/mode", str("dark"))
        a.put("pi/p1", json("""{"id":"p1"}"""))
        assertEquals(2, a.sync().sent)
        val b = phone()
        b.sync()
        assertEquals(a.regs, b.regs)
    }

    @Test
    fun keepsBothTextsOfANoteWrittenTwice() = runTest {
        val (a, b) = phone() to phone()
        a.put("n/notes/n1", note("base"))
        settle(a, b)
        a.put("n/notes/n1", note("from a"))
        later()
        b.put("n/notes/n1", note("from b"))
        settle(a, b)
        assertEquals(listOf("from a", "from b"), a.texts())
        assertEquals(a.texts(), b.texts())
    }

    @Test
    fun anEditBeatsARemoval() = runTest {
        val (a, b) = phone() to phone()
        a.put("n/notes/n1", note("one"))
        settle(a, b)
        a.put("n/notes/n1", note("one, edited"))
        later()
        b.remove("n/notes/n1")
        settle(b, a)
        assertEquals(listOf("one, edited"), a.texts())
        assertEquals(a.texts(), b.texts())
    }

    @Test
    fun anUnknownTableAndFieldArePassedOn() = runTest {
        val (a, b) = phone() to phone()
        drive.seed("um5.zz.data.json", """{"v":1,"regs":{"m/test/1":["${Stamps.make(T0, 1, "zz")}",{"futureField":[1.50]},"extra"]}}""")
        a.sync()
        a.put("tk/1", json("""{"id":1}"""))
        a.sync()
        drive.files.entries.removeAll { it.value.name == "um5.zz.data.json" }
        b.sync()
        assertEquals("""["${Stamps.make(T0, 1, "zz")}",{"futureField":[1.50]},"extra"]""", JsJson.write(b.regs.getValue("m/test/1").raw))
    }

    @Test
    fun aSlowClockDoesNotLoseEdits() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        settle(a, b)
        b.skew = -5 * DAY
        b.put("s/accent", str("Sky"))
        settle(b, a)
        assertEquals("Sky", a.text("s/accent"))
    }

    @Test
    fun anAppThatDiesBeforeTheAnswerMakesNoSecondFile() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        drive.lose = { it == "create" }
        assertEquals("offline", code { a.sync() })
        assertNull(a.store.state.shards.getValue("setup").fileId)
        assertTrue(a.store.state.shards.getValue("setup").nonce != null)
        drive.lose = { false }
        a.sync()
        assertEquals(listOf("um5.k1.setup.json"), files())
        assertEquals("k1", a.store.state.device)
        assertEquals(drive.files.keys.single(), a.store.state.shards.getValue("setup").fileId)
    }

    @Test
    fun aLostAnswerToAnUpdateDoesNotLookLikeACopy() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        a.sync()
        a.put("s/accent", str("Sky"))
        drive.lose = { it == "update" }
        assertEquals("offline", code { a.sync() })
        drive.lose = { false }
        a.sync()
        assertEquals("k1", a.store.state.device)
        assertEquals(1, drive.files.size)
    }

    @Test
    fun anEditDuringTheSendIsSentByTheNextRound() = runTest {
        val (a, b) = phone() to phone()
        a.put("tk/1", json("""{"id":1}"""))
        drive.during = { if (it == "create") { drive.during = {}; a.put("tk/2", json("""{"id":2}""")) } }
        a.sync()
        val s = a.store.state.shards.getValue("data")
        assertNotEquals(s.dirty, s.sent)
        assertEquals(1, a.sync().sent)
        b.sync()
        assertEquals(setOf("tk/1", "tk/2"), b.regs.keys)
    }

    @Test
    fun anEditDuringTheReadingIsNotLost() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        settle(a, b)
        a.put("s/mode", str("dark"))
        settle(a)
        drive.during = { if (it == "read") { drive.during = {}; b.put("s/clockFormat", str("12h")) } }
        settle(b, a)
        assertEquals("12h", a.text("s/clockFormat"))
        assertEquals("dark", b.text("s/mode"))
    }

    @Test
    fun aFailedRoundChangesNothingThatWasNotSent() = runTest {
        val a = phone()
        a.put("tk/1", json("""{"id":1}"""))
        drive.fail = { it == "create" }
        assertEquals("offline", code { a.sync() })
        drive.fail = { false }
        assertEquals(1, a.sync().sent)
    }

    @Test
    fun aCopiedPhoneGetsItsOwnFiles() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        settle(a)
        val twin = phone()
        twin.store.state = a.store.state
        a.put("s/mode", str("dark"))
        twin.put("s/clockFormat", str("12h"))
        settle(a, twin)
        settle(a, twin)
        assertNotEquals(a.store.state.device, twin.store.state.device)
        assertEquals(a.regs, twin.regs)
        assertEquals("12h", a.text("s/clockFormat"))
    }

    @Test
    fun putsItsFilesBackWhenTheyAreGone() = runTest {
        val a = phone()
        a.put("s/accent", str("Mint"))
        settle(a)
        drive.files.clear()
        settle(a)
        val b = phone()
        settle(b)
        assertEquals("Mint", b.text("s/accent"))
    }

    @Test
    fun foldsOldDevicesWhenThereAreOverFortyFiles() = runTest {
        repeat(41) { i ->
            drive.seed("um5.old$i.data.json", """{"v":1,"regs":{"tk/$i":["${Stamps.make(T0, 1, "old$i")}",{"id":$i}]}}""")
        }
        later(91 * DAY)
        val a = phone()
        a.sync()
        assertEquals(listOf("um5.k1.data.json"), files())
        val b = phone()
        b.sync()
        assertEquals(41, b.regs.size)
    }

    @Test
    fun fortyFilesAreLeftAlone() = runTest {
        repeat(40) { drive.seed("um5.old$it.data.json", """{"v":1,"regs":{}}""") }
        later(91 * DAY)
        phone().sync()
        assertEquals(40, drive.files.size)
    }

    @Test
    fun foldingThatFailsRemovesNothing() = runTest {
        repeat(41) { i ->
            drive.seed("um5.old$i.data.json", """{"v":1,"regs":{"tk/$i":["${Stamps.make(T0, 1, "old$i")}",{"id":$i}]}}""")
        }
        later(91 * DAY)
        drive.fail = { it == "create" }
        assertEquals("offline", code { phone().sync() })
        assertEquals(41, drive.files.size)
    }

    @Test
    fun oldRemovalsAreForgotten() = runTest {
        val a = phone()
        a.put("tk/1", json("""{"id":1}"""))
        a.remove("tk/1")
        a.sync()
        later(366 * DAY)
        a.sync()
        assertNull(a.regs["tk/1"])
    }

    @Test
    fun aPointIsKeptOnlyWhenSomethingCameIn() = runTest {
        val (a, b) = phone() to phone()
        a.put("s/accent", str("Mint"))
        a.sync()
        assertEquals(emptyList<String>(), a.store.points.map { it.first })
        b.sync()
        b.sync()
        assertEquals(listOf("join"), b.store.points.map { it.first })
        a.put("s/accent", str("Sky"))
        a.sync()
        b.sync()
        assertEquals(listOf("join", "daily"), b.store.points.map { it.first })
        assertEquals("Mint", b.store.points.last().second.getValue("s/accent").value!!.jsonPrimitive.content)
    }

    @Test
    fun aDeviceWithoutAnIdGetsOne() = runTest {
        val a = phone()
        a.store.state = MemoryStore.State("")
        a.sync()
        assertTrue(a.store.state.device.isNotEmpty())
    }
}
