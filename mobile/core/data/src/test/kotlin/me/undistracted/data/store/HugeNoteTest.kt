package me.undistracted.data.store

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.sync.runRound
import org.junit.Assert.assertEquals
import org.junit.Test

/** A row over 2 MB does not fit the window Android reads a database through. */
class HugeNoteTest : StoreTestBase() {
    // 1.2 million letters, 3 bytes each.
    private val huge = "नेपाली 😀 पात्रो\n".repeat(80_000)

    private fun textIn(value: Any?) = ((value as JsonObject)["text"] as JsonPrimitive).content

    @Test
    fun `a huge note in Devanagari is read back and reaches a second device`() = runTest {
        val phone = open()
        phone.edits.edit {
            putNote("n/notes/big", json("id" to "big", "text" to huge), null)
            put("tk/1", json("id" to "1", "text" to "small"))
        }
        assertEquals(huge, textIn(phone.regs.tableNow("n").getValue("n/notes/big").value))
        assertEquals(huge, textIn(phone.regs.table("n").first().getValue("n/notes/big").value))

        val drive = FakeDrive()
        var n = 0
        runRound(drive, phone.sync, { now }, { "n${++n}" })
        id = "bbbbbbbbbbbb"
        val other = open("other")
        runRound(drive, other.sync, { now }, { "m${++n}" })
        assertEquals(huge, textIn(other.regs.tableNow("n").getValue("n/notes/big").value))

        // Editing it again reads the old row first.
        phone.edits.edit { remove("n/notes/big") }
    }
}
