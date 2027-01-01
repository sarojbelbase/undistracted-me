package me.undistracted.data.sync

import kotlinx.coroutines.test.runTest
import me.undistracted.data.profile.ProfileTestBase
import me.undistracted.data.profile.SignIn
import me.undistracted.data.store.FakeDrive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProfileSyncTest : ProfileTestBase() {
    @Test
    fun `a round sends what waits and says when it ran`() = runTest {
        val drive = FakeDrive()
        val accounts = ProfileSync(profiles, sync, { now }) { drive }
        assertNull(accounts.account("home"))
        assertTrue(accounts.unsent().isEmpty())

        SignIn(profiles).finish(me)
        profiles.workspace("home").addTask("1", "first")
        assertEquals(me.email, accounts.current().email)
        assertEquals(listOf("home"), accounts.unsent())
        assertNull(accounts.lastAt("home"))

        accounts.round("home")
        assertTrue(drive.files.isNotEmpty())
        assertTrue(accounts.unsent().isEmpty())
        assertEquals(now, accounts.lastAt("home"))
    }
}
