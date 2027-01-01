package me.undistracted.data.profile

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.test.runTest
import me.undistracted.data.store.ProfileRow
import me.undistracted.data.store.WorkspaceDb
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private fun account(n: Int) = Account("test$n@example.com")

private fun row(id: String, name: String = "", color: String = "x", icon: String = "x", active: Boolean = false) =
    ProfileRow(id, name, color, icon, home = false, guessed = false, createdAt = 0, email = null, accountName = null, picture = null, active = active)

class ProfileRepoTest : ProfileTestBase() {
    @Test
    fun `a broken list becomes a usable one`() {
        val empty = cleanRegistry(emptyList())
        assertEquals(listOf("home"), empty.items.map { it.id })
        assertEquals("home", empty.activeId)
        assertEquals("Personal", empty.items[0].name)
        assertEquals("Rose", empty.items[0].color)
        assertEquals("lotus", empty.items[0].icon)

        val got = cleanRegistry(listOf(row("home", " Lotus ", active = false), row("g1", "a".repeat(40)), row("g1"), row(" ")))
        assertEquals(listOf("home", "g1"), got.items.map { it.id })
        assertEquals("Personal", got.items[0].name)
        assertEquals("a".repeat(24), got.items[1].name)
        assertEquals("person", got.items[1].icon)
        assertTrue(got.items[0].home)
    }

    @Test
    fun `the same account whatever its case`() {
        assertTrue(sameAccount(Account("Test@Example.com"), Account("test@example.com")))
        assertFalse(sameAccount(null, null))
        assertFalse(sameAccount(Account("a@example.com"), Account("b@example.com")))
    }

    @Test
    fun `a first guess at the look`() {
        val home = cleanRegistry(emptyList()).items
        val work = suggestLook(Account("sam@example.org", "Sam Doe"), home)
        assertEquals("Work", work.name)
        assertEquals("briefcase", work.icon)
        assertTrue(work.color != "Rose")
        val mine = suggestLook(Account("sam@gmail.com", "Sam Doe"), home)
        assertEquals("Sam", mine.name) // Personal is taken
        assertEquals("person", mine.icon)
    }

    @Test
    fun `eight profiles at most and home stays`() = runTest {
        for (n in 1..7) assertNotNull(profiles.create("P$n", "Rose", "person", account(n)))
        assertNull(profiles.create("P8", "Rose", "person", account(8)))
        assertEquals(8, profiles.all.first().size)
        assertFalse(profiles.remove("home"))
        assertEquals(8, profiles.list().size)
    }

    @Test
    fun `an account has one profile`() = runTest {
        val first = profiles.create("A", "Rose", "person", account(1))!!
        val again = profiles.create("B", "Rose", "person", Account("TEST1@example.com"))!!
        assertEquals(first.id, again.id)
        assertEquals(2, profiles.list().size)
    }

    @Test
    fun `each profile has its own database`() = runTest {
        val a = profiles.create("A", "Rose", "person", account(1))!!
        profiles.workspace("home").addTask("1", "at home")
        profiles.workspace(a.id).addTask("2", "at work")
        assertEquals(mapOf("tk/1" to "at home"), profiles.workspace("home").shown("tk"))
        assertEquals(mapOf("tk/2" to "at work"), profiles.workspace(a.id).shown("tk"))
        assertTrue(context.getDatabasePath(WorkspaceDb.name("home")).exists())
        assertTrue(context.getDatabasePath(WorkspaceDb.name(a.id)).exists())
        assertTrue(profiles.workspace(a.id) === profiles.workspace(a.id))
    }

    @Test
    fun `opening and removing`() = runTest {
        val a = profiles.create("A", "Rose", "person", account(1))!!
        assertEquals("home", profiles.active.first().id)
        assertTrue(profiles.open(a.id))
        assertFalse(profiles.open("nobody"))
        assertEquals(a.id, profiles.active.first().id)

        profiles.workspace(a.id).addTask("2", "at work")
        profiles.points(a.id).keep("join")
        assertTrue(profiles.remove(a.id))
        assertEquals("home", profiles.active.first().id)
        assertFalse(context.getDatabasePath(WorkspaceDb.name(a.id)).exists())
        assertTrue(runCatching { profiles.workspace(a.id) }.isFailure)

        val again = profiles.create("A", "Rose", "person", account(1))!!
        assertTrue(profiles.workspace(again.id).shown("tk").isEmpty())
        assertTrue(profiles.points(again.id).list().isEmpty())
    }

    @Test
    fun `a profile removed while it is asked for gets no new database`() = runTest {
        val a = profiles.create("A", "Rose", "person", account(1), guessed = true)!!
        profiles.close() // not open yet, as after a start of the app
        val gate = CompletableDeferred<Unit>()
        // As remove() does: it holds the list while the profile goes.
        val removing = launch(Dispatchers.Default) {
            profiles.changing {
                gate.await()
                appDb!!.profiles().delete(a.id)
            }
        }
        val opening = async(Dispatchers.Default) {
            delay(100)
            runCatching { profiles.workspace(a.id) }
        }
        withContext(Dispatchers.Default) { delay(500) }
        gate.complete(Unit)
        removing.join()
        assertTrue(opening.await().isFailure)
    }

    @Test
    fun `a guessed look is not written, a chosen one is`() = runTest {
        val a = profiles.create("Work", "Indigo", "briefcase", account(1), guessed = true)!!
        assertTrue(profiles.workspace(a.id).shown("p").isEmpty())
        profiles.edit(a.id, "Office", "Indigo", "briefcase")
        assertEquals("Office", profiles.workspace(a.id).shown("p")["p/name"])
        assertFalse(profiles.get(a.id)!!.guessed)

        val b = profiles.create("Mine", "Blue", "star", account(2))!!
        assertEquals("Mine", profiles.workspace(b.id).shown("p")["p/name"])
    }
}
