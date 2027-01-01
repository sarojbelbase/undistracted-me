package me.undistracted.data.profile

import kotlinx.coroutines.test.runTest
import me.undistracted.data.store.FakeDrive
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveSaved
import me.undistracted.sync.SyncError
import me.undistracted.sync.runRound
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** Rounds that stop half way: Drive full, the line gone or the app killed after the join. */
class OddRoundsTest : ProfileTestBase() {
    /** [writes] saves work, then every one fails with [code]. */
    private class Stops(private val drive: FakeDrive, private var writes: Int, private val code: String) : Drive by drive {
        private fun spend() {
            if (writes-- <= 0) throw SyncError(code)
        }

        override suspend fun create(name: String, text: String): DriveSaved {
            spend()
            return drive.create(name, text)
        }

        override suspend fun update(id: String, text: String): DriveSaved? {
            spend()
            return drive.update(id, text)
        }
    }

    private suspend fun stopsThenSends(code: String, writes: Int) {
        SignIn(profiles).finish(me)
        val phone = profiles.workspace("home")
        val office = computer()
        val drive = FakeDrive()
        office.addTask("1", "from the computer")
        runRound(drive, office.sync, { now }, ::newId)
        phone.addTask("2", "from the phone")
        phone.addNote("a", "फोनको नोट")

        assertThrows(SyncError::class.java) {
            kotlinx.coroutines.runBlocking { sync.round("home", Stops(drive, writes, code)) }
        }
        // Killed here: the next round starts from what is stored.
        sync.round("home", drive)
        runRound(drive, office.sync, { now }, ::newId)

        val both = mapOf("tk/1" to "from the computer", "tk/2" to "from the phone")
        assertEquals(both, phone.shown("tk"))
        assertEquals(both, office.shown("tk"))
        assertEquals(mapOf("n/notes/a" to "फोनको नोट"), office.shown("n"))
        assertEquals(drive.files.values.map { it.first.name }.distinct().size, drive.files.size)
    }

    @Test
    fun `Drive full at the first save loses nothing`() = runTest { stopsThenSends("full", 0) }

    @Test
    fun `offline between two saves loses nothing`() = runTest { stopsThenSends("offline", 1) }
}
