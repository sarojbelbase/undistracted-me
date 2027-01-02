package me.undistracted.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.WorkInfo
import androidx.work.WorkManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.notes.newNoteList
import me.undistracted.data.profile.Account
import me.undistracted.data.store.BindingRow
import me.undistracted.design.testing.testContext
import me.undistracted.sync.Paths
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** What the real `Application` does for widgets and background work. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class BackgroundTest {
    private val app = testContext() as App
    private val graph = app.graph

    private suspend fun account(address: String) =
        graph.profiles.create("Work", "Rose", "person", Account(address))!!.id

    private fun place(profile: String) = graph.appDb.bindings().put(BindingRow(1, "tasks", profile, "tasks", "{}"))

    private fun jobRuns(): Boolean = WorkManager.getInstance(app).getWorkInfosForUniqueWork("um-refresh").get()
        .any { it.state != WorkInfo.State.CANCELLED }

    @Test
    fun theHourlyJobRunsOnlyForAPlacedWidgetOrAnAccount() = runBlocking(Dispatchers.IO) {
        graph.planJobs()
        assertTrue(!jobRuns())

        place("home")
        app.widgetsChanged()
        assertTrue(jobRuns())

        graph.appDb.bindings().delete(1)
        app.widgetsChanged()
        assertTrue(!jobRuns())

        val work = account("test@example.com")
        graph.planJobs()
        assertTrue(jobRuns())

        graph.profiles.signOut(work)
        assertTrue(!jobRuns())
    }

    @Test
    fun shownProfilesAndTheOneInUseAreRefreshedEachWithAnAccount() = runBlocking(Dispatchers.IO) {
        val shown = account("test@example.com")
        val current = account("test2@example.com")
        account("test3@example.com")
        place(shown)
        graph.profiles.open(current)
        // Tasks and contacts are asked for each.
        assertEquals(2, app.background.refreshers().count { it.key != "contacts" })
        assertEquals(2, app.background.refreshers().count { it.key == "contacts" })
        // The home profile has no account.
        graph.profiles.open("home")
        assertEquals(2, app.background.refreshers().size)
    }

    @Test
    fun signingOutTakesTheGoogleTasksOfThatProfile() = runBlocking(Dispatchers.IO) {
        val work = account("test@example.com")
        val other = account("test2@example.com")
        val list = """[{"id":"g1","title":"From Google","completed":false,"listId":"L"}]"""
        for (id in listOf(work, other)) graph.profiles.workspace(id).cache.put("google_tasks", list, graph.now())
        graph.profiles.signOut(work)
        assertNull(graph.profiles.workspace(work).cache.get("google_tasks"))
        assertTrue(graph.profiles.workspace(other).cache.get("google_tasks") != null)
    }

    @Test
    fun aNewNoteGoesToAListAWidgetShows() = runBlocking(Dispatchers.IO) {
        val ws = graph.profiles.workspace("home")
        assertEquals("notes", newNoteList(ws))
        val id = "notes_1_abcd"
        ws.edits.edit { put(Paths.of("w", id), JsonObject(mapOf("id" to JsonPrimitive(id), "type" to JsonPrimitive("notes")))) }
        assertEquals(id, newNoteList(ws))
    }
}
