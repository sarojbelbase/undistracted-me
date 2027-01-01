package me.undistracted.data.profile

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.FakeDrive
import me.undistracted.data.store.json
import me.undistracted.sync.runRound
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val DAY = 24L * 60 * 60 * 1000

class PointsTest : ProfileTestBase() {
    @Test
    fun `at most five, newest first`() = runTest {
        val points = profiles.points("home")
        repeat(7) { points.keep("restore"); now += 1 }
        val list = points.list()
        assertEquals(5, list.size)
        assertEquals(list.sortedByDescending { it.at }, list)
    }

    @Test
    fun `one daily version a day`() = runTest {
        val points = profiles.points("home")
        points.keep("join")
        now += DAY / 2
        points.keep("daily")
        assertEquals(1, points.list().size)
        now += DAY
        points.keep("daily")
        points.keep("daily")
        assertEquals(listOf("daily", "join"), points.list().map { it.reason })
    }

    @Test
    fun `going back is an edit that reaches the other device`() = runTest {
        val phone = profiles.workspace("home")
        val points = profiles.points("home")
        phone.addTask("1", "first")
        phone.addTask("2", "second")
        phone.addNote("a", "old text")
        phone.edits.edit { put("x/money/e1", json("id" to "e1")); put("l/lg", JsonPrimitive("layout")) }
        points.keep("daily")
        val point = points.list().single()

        now += 1000
        phone.edits.edit {
            remove("tk/1")
            put("tk/2", json("id" to "2", "text" to "changed"))
            put("tk/3", json("id" to "3", "text" to "later"))
            putNote("n/notes/a", json("id" to "a", "text" to "new text"), null)
            put("ev/5", json("id" to "5", "text" to "a new kind"))
            put("s/timeFormat", JsonPrimitive("24h"))
        }
        val drive = FakeDrive()
        val computer = computer()
        runRound(drive, phone.sync, { now }, ::newId)
        runRound(drive, computer.sync, { now }, ::newId)
        assertEquals(3, computer.shown("tk").size + computer.shown("ev").size)

        now += 1000
        assertTrue(points.restore(point.at))
        runRound(drive, phone.sync, { now }, ::newId)
        runRound(drive, computer.sync, { now }, ::newId)

        for (device in listOf(phone, computer)) {
            assertEquals(mapOf("tk/1" to "first", "tk/2" to "second"), device.shown("tk"))
            assertEquals(mapOf("n/notes/a" to "old text"), device.shown("n"))
            // A list the version did not know is left alone, as in the extension.
            assertEquals(mapOf("ev/5" to "a new kind"), device.shown("ev"))
            assertEquals(1, device.shown("x").size)
        }
        assertEquals(listOf("restore", "daily"), points.list().map { it.reason })
    }

    @Test
    fun `an empty version takes nothing away`() = runTest {
        val points = profiles.points("home")
        points.keep("join")
        val empty = points.list().single()
        now += 1
        profiles.workspace("home").addTask("1", "kept")
        assertTrue(points.restore(empty.at))
        assertEquals(mapOf("tk/1" to "kept"), profiles.workspace("home").shown("tk"))
        assertFalse(points.restore(42))
    }
}
