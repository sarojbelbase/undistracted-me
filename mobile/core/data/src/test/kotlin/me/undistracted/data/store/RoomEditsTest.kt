package me.undistracted.data.store

import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.sync.Merge
import me.undistracted.sync.Regs
import me.undistracted.sync.Stamps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RoomEditsTest : StoreTestBase() {
    private suspend fun Workspace.shard(name: String) = sync.tx { it.shard(name) }
    private suspend fun Workspace.all(): Regs = sync.tx { it.regs() }
    private fun Regs.text(path: String) = getValue(path).value.toString()

    @Test
    fun editWritesStampsAndMarksTouchedShards() = runBlocking {
        val ws = open()
        ws.edits.edit {
            put("tk/a", json("title" to "one"))
            put("n/notes/b", json("id" to "b", "text" to "hello"))
        }
        val regs = ws.all()
        assertEquals(Stamps.make(now, 1, id), regs.getValue("tk/a").stamp)
        assertEquals("""{"$id":1}""", regs.getValue("n/notes/b").seen.toString())
        assertEquals(1, ws.shard("data").dirty)
        assertEquals(1, ws.shard("notes").dirty)
        assertEquals(0, ws.shard("setup").dirty)
        assertEquals(1, edited)
    }

    @Test
    fun aCancelledCallerStillAsksForASync() = runBlocking {
        val ws = open()
        lateinit var caller: Job
        caller = launch(start = CoroutineStart.LAZY) {
            ws.edits.edit {
                caller.cancel()
                put("tk/a", text("one"))
            }
        }
        caller.join()
        assertTrue("tk/a" in ws.all())
        assertEquals(1, edited)
    }

    @Test
    fun nothingNewWritesNothing() = runBlocking {
        val ws = open()
        ws.edits.edit { put("tk/a", text("one")) }
        ws.edits.edit {
            put("tk/a", text("one"))
            put("s/clockFormat", text("24h")) // the default
            remove("tk/never")
        }
        assertEquals(1, ws.shard("data").dirty)
        assertNull(ws.all()["s/clockFormat"])
        assertEquals(1, edited)
    }

    @Test
    fun getSeesWhatTheSameEditDid() = runBlocking {
        val ws = open()
        ws.edits.edit { put("tk/a", text("one")) }
        ws.edits.edit {
            assertEquals(text("one"), get("tk/a"))
            remove("tk/a")
            assertNull(get("tk/a"))
            put("tk/b", text("two"))
            assertEquals(text("two"), get("tk/b"))
            assertEquals(this@RoomEditsTest.now, now)
        }
        assertTrue(ws.all().getValue("tk/a").isRemoved)
    }

    @Test
    fun arrangeStoresAnOrderOnlyWhenItDiffers() = runBlocking {
        val ws = open()
        ws.edits.edit {
            put("x/expense/new id", text("unused"))
            remove("x/expense/new id")
        }
        ws.edits.edit {
            put("x/expense/b", text("2"))
            put("x/expense/a%20a", text("1"))
            arrange("x/expense", listOf("b", "a a")) // newest first: the other way than by stamp
        }
        assertEquals(listOf("b", "a%20a"), Merge.orderedIds(ws.all(), "x/expense", true))
        val order = ws.all()["x/expense/~"]!!.value!!.jsonArray.map { it.jsonPrimitive.content }
        assertEquals(listOf("b", "a%20a"), order)
        val before = ws.all()["x/expense/~"]!!.stamp
        now += 1000
        ws.edits.edit { arrange("x/expense", listOf("b", "a a")) }
        assertEquals(before, ws.all()["x/expense/~"]!!.stamp)
    }

    @Test
    fun aCrashInsideAnEditLeavesNothing() = runBlocking {
        val ws = open()
        runCatching {
            ws.edits.edit {
                put("tk/a", text("one"))
                error("crash")
            }
        }
        // The second change is refused while the edit is being written.
        runCatching {
            ws.edits.edit {
                put("tk/b", text("two"))
                put("n/notes/c", text("not an object"))
            }
        }
        runCatching<Unit> {
            ws.sync.tx { tx ->
                tx.joined = true
                tx.setMerged(mapOf("f" to "m"))
                error("crash")
            }
        }
        assertEquals(emptyMap<String, Any>(), ws.all())
        assertEquals(0, ws.shard("data").dirty)
        assertEquals(false, ws.sync.tx { it.joined })
        assertEquals(emptyMap<String, String>(), ws.sync.tx { it.merged() })
        assertEquals(0, edited)
    }

    private suspend fun Workspace.note(value: String, base: me.undistracted.sync.Reg?) =
        edits.edit { putNote("n/notes/a", json("id" to "a", "text" to value), base) }

    private suspend fun Workspace.noteTexts() = all().filter { Merge.isNotePath(it.key) }
        .values.map { it.value.toString() }

    @Test
    fun aNoteSavedOnWhatItReadIsAPlainSave() = runBlocking {
        val ws = open()
        ws.note("first", null)
        ws.note("second", ws.all()["n/notes/a"])
        assertEquals(1, ws.noteTexts().size)
        assertTrue(ws.all().text("n/notes/a").contains("second"))
    }

    @Test
    fun aNoteChangedByAnotherDeviceMeanwhileKeepsBothTexts() = runBlocking {
        val ws = open()
        ws.note("first", null)
        val base = ws.all().getValue("n/notes/a")
        // A round brought an edit of another device.
        val theirs = me.undistracted.sync.applyEdit(
            ws.all(),
            listOf(me.undistracted.sync.Put("n/notes/a", json("id" to "a", "text" to "from the computer"))),
            now + 10, "bbbbbbbbbbbb", { _, _ -> false },
        )
        ws.sync.tx { it.put(theirs) }
        now += 20
        ws.note("from the phone", base)
        val texts = ws.noteTexts()
        assertEquals(2, texts.size)
        assertTrue(ws.all().text("n/notes/a").contains("from the phone"))
        assertTrue(texts.any { it.contains("from the computer") })
    }

    @Test
    fun aNoteChangedByThisPhoneMeanwhileKeepsBothTexts() = runBlocking {
        val ws = open()
        ws.note("first", null)
        val base = ws.all().getValue("n/notes/a")
        ws.edits.edit { put("n/notes/a", json("id" to "a", "text" to "shared from another app")) }
        ws.note("typed in the editor", base)
        val texts = ws.noteTexts()
        assertEquals(2, texts.size)
        assertTrue(ws.all().text("n/notes/a").contains("typed in the editor"))
        assertTrue(texts.any { it.contains("shared from another app") })
    }

    @Test
    fun anEditAndARoundAtTheSameTimeLoseNothing() = runBlocking {
        val ws = open()
        val drive = FakeDrive()
        var n = 0
        val newId = { "n${++n}" }
        val writer = Thread {
            runBlocking { repeat(100) { i -> ws.edits.edit { put("tk/t$i", text("task $i")) } } }
        }
        writer.start()
        var rounds = 0
        while (writer.isAlive || rounds < 2) {
            me.undistracted.sync.runRound(drive, ws.sync, { now }, newId)
            rounds++
        }
        writer.join()
        me.undistracted.sync.runRound(drive, ws.sync, { now }, newId)
        assertEquals(100, ws.all().size)
        val sent = drive.files.values.single { it.first.name.endsWith(".data.json") }.second
        repeat(100) { assertTrue("task $it was not sent", sent.contains("\"tk/t$it\"")) }
        val data = ws.shard("data")
        assertEquals(data.dirty, data.sent)
    }

    @Test
    fun aRestoredBackupKeepsJoinedAndSendsAllAgain() = runBlocking {
        var ws = open()
        ws.edits.edit { put("tk/a", text("one")) }
        ws.sync.tx { tx ->
            tx.joined = true
            for (name in listOf("setup", "data", "notes", "pocket")) {
                tx.setShard(name, me.undistracted.sync.ShardState(3, 3, "file-$name", "nonce"))
            }
        }
        ws.close()
        context.noBackupFilesDir.deleteRecursively() // a new phone: the database came, the id did not
        id = "cccccccccccc"
        ws = open()
        ws.sync.tx { tx ->
            assertTrue(tx.joined)
            assertEquals("cccccccccccc", tx.device())
            for (name in listOf("setup", "data", "notes", "pocket")) {
                val s = tx.shard(name)
                assertNotEquals(name, s.dirty, s.sent)
                assertNull(s.fileId)
                assertNull(s.nonce)
            }
        }
        assertEquals(1, ws.all().size)
    }

    @Test
    fun aNewIdSetByARoundIsNotTakenForARestore() = runBlocking {
        val ws = open()
        ws.sync.tx { it.setShard("data", me.undistracted.sync.ShardState(1, 1, "f", "x")) }
        ws.sync.tx { it.setDevice("dddddddddddd") }
        ws.sync.tx {
            assertEquals("dddddddddddd", it.device())
            assertEquals("f", it.shard("data").fileId)
        }
        assertEquals("dddddddddddd", deviceId().get())
    }

    @Test
    fun theDeviceIdIsTwelveHexCharactersOutsideTheBackup() {
        val first = DeviceId(context).get()
        assertTrue(first, Regex("[0-9a-f]{12}").matches(first))
        assertEquals(first, DeviceId(context).get())
        assertTrue(context.noBackupFilesDir.listFiles()!!.any { it.readText() == first })
    }

    @Test
    fun keepPointGoesToItsKeeper() = runBlocking {
        open().sync.keepPoint("daily")
        assertEquals(listOf("daily"), kept)
    }
}
