package me.undistracted.data.profile

import kotlinx.coroutines.test.runTest
import me.undistracted.data.google.accountId
import me.undistracted.data.store.FakeDrive
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveSaved
import me.undistracted.sync.SyncError
import me.undistracted.sync.runRound
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SignInTest : ProfileTestBase() {
    private val signIn get() = SignIn(profiles)

    @Test
    fun `the first account stays with the profile in use`() = runTest {
        profiles.workspace("home").addTask("1", "mine")
        assertEquals(SignInResult.Linked("home"), signIn.finish(me))
        assertEquals("test@example.com", profiles.accountOf("home"))
        assertEquals(mapOf("tk/1" to "mine"), profiles.workspace("home").shown("tk"))
        assertEquals(SignInResult.Linked("home"), signIn.finish(me.copy(email = "Test@Example.com")))
        assertEquals(1, profiles.list().size)
    }

    @Test
    fun `another account gets its own profile and no record moves`() = runTest {
        signIn.finish(me)
        profiles.workspace("home").addTask("1", "mine")
        val id = accountId(work.email)
        assertEquals(SignInResult.Joined(id), signIn.finish(work))
        assertEquals(id, profiles.current().id)
        assertTrue(profiles.current().guessed)
        assertTrue(profiles.workspace(id).regs.tableNow("tk").isEmpty())
        assertTrue(profiles.workspace(id).regs.tableNow("p").isEmpty())
        assertEquals("test@example.com", profiles.accountOf("home"))
    }

    @Test
    fun `the account of another profile switches to it and mixes nothing`() = runTest {
        signIn.finish(me)
        profiles.workspace("home").addTask("1", "mine")
        val id = (signIn.finish(work) as SignInResult.Joined).profileId
        profiles.workspace(id).addTask("2", "at work")
        val home = profiles.workspace("home").regs.tableNow("tk")
        val office = profiles.workspace(id).regs.tableNow("tk")

        assertEquals(SignInResult.SwitchedTo("home"), signIn.finish(me))
        assertEquals("home", profiles.current().id)
        assertEquals(SignInResult.SwitchedTo(id), signIn.finish(work))
        assertEquals(id, profiles.current().id)

        assertEquals(2, profiles.list().size)
        assertEquals(home, profiles.workspace("home").regs.tableNow("tk"))
        assertEquals(office, profiles.workspace(id).regs.tableNow("tk"))
    }

    @Test
    fun `no room for a ninth account`() = runTest {
        signIn.finish(me)
        for (n in 1..7) signIn.finish(me.copy(email = "test$n@example.com"))
        val before = profiles.current().id
        assertEquals(SignInResult.TooMany, signIn.finish(work))
        assertEquals(before, profiles.current().id)
        assertEquals(8, profiles.list().size)
    }

    @Test
    fun `a database of another account is never handed on`() = runTest {
        signIn.finish(me)
        profiles.workspace("home").addTask("1", "mine")
        // As when the list of profiles was lost and the database stayed.
        profiles.changing { put(current().copy(account = null)) }

        assertEquals(SignInResult.Joined(accountId(work.email)), signIn.finish(work))
        assertEquals(null, profiles.accountOf("home"))
        profiles.open("home")
        assertEquals(SignInResult.Linked("home"), signIn.finish(me))
    }

    @Test
    fun `no round for a profile without its account`() = runTest {
        val drive = FakeDrive()
        val none = runCatching { sync.round("home", drive) }.exceptionOrNull()
        assertEquals("signed_out", (none as SyncError).code)
        assertTrue(drive.files.isEmpty())
    }

    @Test
    fun `first sync to an empty account sends all`() = runTest {
        val phone = profiles.workspace("home")
        phone.addTask("1", "mine")
        phone.addNote("a", "a thought")
        signIn.finish(me)
        val drive = FakeDrive()
        sync.round("home", drive)

        val computer = computer()
        runRound(drive, computer.sync, { now }, ::newId)
        assertEquals(mapOf("tk/1" to "mine"), computer.shown("tk"))
        assertEquals(mapOf("n/notes/a" to "a thought"), computer.shown("n"))
    }

    @Test
    fun `first sync with account files keeps records made on the phone`() = runTest {
        val drive = FakeDrive()
        val computer = computer()
        computer.addTask("9", "from the computer")
        computer.addNote("a", "the computer text")
        computer.edits.edit { put("p/name", me.nameValue()) }
        runRound(drive, computer.sync, { now }, ::newId)
        now += 1000

        signIn.finish(work)
        val phone = profiles.workspace("home")
        phone.addTask("1", "from the phone")
        phone.addNote("a", "the phone text") // the same id as on the computer
        sync.round("home", drive)

        assertEquals(mapOf("tk/1" to "from the phone", "tk/9" to "from the computer"), phone.shown("tk"))
        assertEquals(setOf("the computer text", "the phone text"), phone.shown("n").values.toSet())
        assertEquals("the computer text", phone.shown("n")["n/notes/a"])
        assertEquals("Test Person", profiles.get("home")!!.name)
        assertEquals(listOf("join"), profiles.points("home").list().map { it.reason })

        sync.round("home", drive) // the copy goes up
        runRound(drive, computer.sync, { now }, ::newId)
        assertEquals(phone.shown("tk"), computer.shown("tk"))
        assertEquals(phone.shown("n"), computer.shown("n"))
    }

    @Test
    fun `a note written while the account is read comes back too`() = runTest {
        val drive = FakeDrive()
        val computer = computer()
        computer.addNote("a", "the computer text")
        runRound(drive, computer.sync, { now }, ::newId)
        now += 1000

        signIn.finish(work)
        val phone = profiles.workspace("home")
        val slow = object : Drive by drive {
            override suspend fun read(id: String): String? {
                if (phone.shown("n").isEmpty()) phone.addNote("a", "written meanwhile")
                return drive.read(id)
            }
        }
        sync.round("home", slow)

        assertEquals(setOf("the computer text", "written meanwhile"), phone.shown("n").values.toSet())
    }

    @Test
    fun `the copy of a note is there before anything is sent`() = runTest {
        val drive = FakeDrive()
        val computer = computer()
        computer.addNote("a", "the computer text")
        runRound(drive, computer.sync, { now }, ::newId)
        now += 1000

        signIn.finish(work)
        val phone = profiles.workspace("home")
        phone.addTask("1", "from the phone")
        phone.addNote("a", "the phone text")
        var atFirstWrite: Set<String>? = null
        // As when the process dies while sending: nothing after this point runs.
        val dies = object : Drive by drive {
            override suspend fun create(name: String, text: String): DriveSaved {
                if (atFirstWrite == null) atFirstWrite = phone.shown("n").values.toSet()
                return drive.create(name, text)
            }
        }
        sync.round("home", dies)

        assertEquals(setOf("the computer text", "the phone text"), atFirstWrite)
        // The copy is sent, in this round or marked for the next.
        sync.round("home", drive)
        runRound(drive, computer.sync, { now }, ::newId)
        assertEquals(phone.shown("n"), computer.shown("n"))
    }

    private fun me.undistracted.data.google.UserInfo.nameValue() = kotlinx.serialization.json.JsonPrimitive(name)

    @Test
    fun `the look of an account comes from its files`() = runTest {
        val drive = FakeDrive()
        val computer = computer()
        computer.edits.edit {
            put("p/name", kotlinx.serialization.json.JsonPrimitive("Office"))
            put("p/color", kotlinx.serialization.json.JsonPrimitive("Nothing"))
        }
        runRound(drive, computer.sync, { now }, ::newId)
        assertEquals(KnownLook(name = "Office"), lookFromDrive(drive))
        assertEquals(KnownLook(), lookFromDrive(FakeDrive()))
    }

    @Test
    fun `signing out stops the account until it signs in again`() = runTest {
        signIn.finish(me)
        val id = profiles.current().id

        profiles.signOut(id)
        assertEquals(null, profiles.accountOf(id))
        assertEquals(me.email, profiles.current().account?.email)

        assertEquals(SignInResult.Linked(id), signIn.finish(me))
        assertEquals(me.email, profiles.accountOf(id))
    }
}
