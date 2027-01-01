package me.undistracted.app

import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.runBlocking
import me.undistracted.app.tasks.Connection
import me.undistracted.app.tasks.GoogleList
import me.undistracted.app.tasks.TaskList
import me.undistracted.app.tasks.TaskParts
import me.undistracted.app.tasks.TasksRoute
import me.undistracted.app.tasks.TasksScreen
import me.undistracted.app.tasks.TasksState
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.google.GoogleScopes
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.data.tasks.tasks
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** 2027-01-01 00:00 UTC. */
private const val NOW = 1_798_761_600_000

private class Tokens(var state: TokenState = TokenState.Ok("t", setOf(GoogleScopes.TASKS))) : GoogleTokens {
    override suspend fun token(profileId: String, renew: Boolean) = state
    override suspend fun signIn() = state
    override suspend fun ask(profileId: String, scope: String) = state
    override suspend fun fromScreen(data: Intent?) = state
}

/** Google's list in memory. With [problem] set, a change is not taken. */
private class Google : GoogleList {
    override val state = MutableStateFlow(Loadable<List<Task>>(null, null, null))
    var problem: Problem? = null
    val calls = mutableListOf<String>()

    fun has(vararg tasks: Task) {
        state.value = Loadable(tasks.toList(), NOW - 2 * 60_000, null)
    }

    private fun take(call: String): Problem? {
        calls += call
        return problem
    }

    override suspend fun refresh(force: Boolean) = take("refresh")
    override suspend fun add(title: String, notes: String?, due: String?) = take("add $title|$notes|$due")
    override suspend fun toggle(id: String) = take("toggle $id")
    override suspend fun update(id: String, patch: TaskPatch) = take("update $id ${patch.title}|${patch.notes}|${patch.due}")
    override suspend fun remove(id: String) = take("remove $id")
}

private fun google(id: String, title: String, done: Boolean = false, due: String? = null, notes: String? = null) =
    Task(id, title, done, due, notes, "L1")

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class TasksScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var clock = NOW
    private var ids = 0
    private var online = true
    private val tokens = Tokens()
    private val google = Google()
    private var dark by mutableStateOf(false)
    private var opened: Workspace? = null

    private val ws by lazy {
        val context = testContext()
        Workspace.open(context, "tasks-test", DeviceId(context), { clock }, {}, {}).also { opened = it }
    }

    @After
    fun close() {
        opened?.close()
    }

    private fun parts() = TaskParts(
        "tasks-test", ws.tasks, google, tokens, { online }, emptyFlow(), { null },
        { clock }, { ZoneId.of("UTC") }, { "t${++ids}" },
    )

    private fun themed(content: @Composable () -> Unit): @Composable () -> Unit = {
        UmTheme(Look.of(null), dark) { Page(content) }
    }

    private fun route(): @Composable () -> Unit {
        val parts = parts()
        return themed { TasksRoute(parts, {}, {}) }
    }

    private fun show() = compose.setContent(route())

    /** Not connected: the local list is the one on screen. */
    private fun showLocal() {
        tokens.state = TokenState.SignedOut
        show()
        waitFor("No local tasks yet", "Local")
    }

    private fun add(title: String, due: String? = null, notes: String? = null) = runBlocking {
        clock++
        ws.tasks.add(title, clock, { "t${++ids}" }, notes, due)!!
    }

    private fun stored() = runBlocking { ws.tasks.now() }

    private fun there(text: String) = compose.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isNotEmpty()

    private fun waitFor(vararg texts: String) = compose.waitUntil(10_000) { texts.any(::there) }

    private fun waitGone(text: String) = compose.waitUntil(10_000) { !there(text) }

    private fun click(text: String) = compose.onNodeWithText(text).performClick()

    private fun tapAdd() = compose.onNodeWithContentDescription("Add task").performClick()

    private fun field(name: String) = compose.onNode(hasContentDescription(name) and hasAction(SemanticsActions.SetText))

    private fun hasAction(key: androidx.compose.ui.semantics.SemanticsPropertyKey<*>) =
        SemanticsMatcher("has ${key.name}") { node -> node.config.any { it.key == key } }

    // Set without focus: a focused field on the page itself changes how a later test of the run lays out.
    private fun search(text: String) =
        field("Search tasks").performSemanticsAction(SemanticsActions.SetText) { it(AnnotatedString(text)) }

    private fun hold(text: String) = compose.onNodeWithText(text).performTouchInput { longClick() }

    @Test
    fun addedTickedEditedDeletedAndUndone() {
        showLocal()
        tapAdd()
        waitFor("New task")
        field("Task").performTextInput("Send the invoice")
        field("Note").performTextInput("To the studio")
        click("Add task")
        waitFor("To the studio")
        assertEquals("Send the invoice" to "To the studio", stored().single().let { it.title to it.notes })

        // The note is also in the dialog's field, so wait for the row itself.
        val tick = "Mark “Send the invoice” as done"
        compose.waitUntil(10_000) { compose.onAllNodes(hasContentDescription(tick)).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithContentDescription(tick).performClick()
        waitFor("Completed")
        assertTrue(stored().single().completed)

        click("Send the invoice")
        waitFor("Edit task")
        clock += 1000
        field("Task").performTextReplacement("Send both invoices")
        click("Save changes")
        waitFor("Send both invoices")
        waitGone("Change anything about it")
        assertEquals(clock, stored().single().updatedAt)

        hold("Send both invoices")
        click("Delete task")
        waitFor("Deleted “Send both invoices”")
        assertTrue(stored().isEmpty())
        click("Undo")
        waitFor("Completed")
        assertEquals("Send both invoices", stored().single().title)
    }

    @Test
    fun savingWithoutAChangeLeavesTheTaskWhereItWas() {
        val old = add("Water the plants", due = "2027-01-03")
        showLocal()
        waitFor("Water the plants")
        click("Water the plants")
        waitFor("Save changes")
        clock += 5000
        click("Save changes")
        waitGone("Change anything about it")
        assertEquals(old.updatedAt, stored().single().updatedAt)
    }

    @Test
    fun aDateTypedInTheTitleSetsTheDueDate() {
        showLocal()
        tapAdd()
        waitFor("New task")
        field("Task").performTextInput("Pay rent tomorrow")
        compose.onNodeWithText("Keep “tomorrow” as text").assertExists()
        click("Add task")
        waitFor("Tomorrow")
        assertEquals("Pay rent" to "2027-01-02", stored().single().let { it.title to it.due })
    }

    @Test
    fun keptWordsStayInTheTitle() {
        showLocal()
        tapAdd()
        waitFor("New task")
        field("Task").performTextInput("Read the book tomorrow")
        click("Keep “tomorrow” as text")
        click("Add task")
        waitFor("Read the book tomorrow")
        assertNull(stored().single().due)
    }

    @Test
    fun theDueDateCanBeCleared() {
        add("File the form", due = "2026-12-30")
        showLocal()
        waitFor("Overdue · Dec 30")
        click("File the form")
        waitFor("Save changes")
        compose.onNodeWithContentDescription("Clear due date").performClick()
        click("Save changes")
        waitGone("Overdue")
        assertNull(stored().single().due)
    }

    @Test
    fun unsavedTextSurvivesRotationAndLeavingAsks() {
        tokens.state = TokenState.SignedOut
        val restore = StateRestorationTester(compose)
        restore.setContent(route())
        waitFor("No local tasks yet")
        tapAdd()
        waitFor("New task")
        field("Task").performTextInput("Call the bank")
        field("Note").performTextInput("About the card")
        restore.emulateSavedInstanceStateRestore()
        waitFor("Call the bank")
        compose.onNodeWithText("About the card").assertExists()
        click("Cancel")
        compose.onNodeWithText("Discard your changes?").assertExists()
        click("Discard")
        waitGone("What needs doing")
        assertTrue(stored().isEmpty())
    }

    @Test
    fun searchShowsEveryHit() {
        (1..12).forEach { add("Done thing $it") }
        runBlocking { stored().reversed().forEach { ws.tasks.toggle(it.id, ++clock) } }
        add("Open one")
        showLocal()
        waitFor("Open one")
        compose.onNodeWithText("Completed").assertExists()
        compose.onNodeWithText("12").assertExists()
        // The oldest two of twelve are left out until they are searched for.
        compose.onNodeWithText("Done thing 1").assertDoesNotExist()
        search("thing 1")
        waitFor("Search results")
        compose.onNodeWithText("4 results").assertExists()
        search("nothing like it")
        waitFor("No matching tasks")
        click("Clear search")
        waitFor("Open one")
    }

    @Test
    fun withoutAnAccountGoogleAsksToConnect() {
        tokens.state = TokenState.SignedOut
        show()
        waitFor("No local tasks yet")
        compose.onNode(hasText("Google") and hasAction(SemanticsActions.OnClick)).performClick()
        compose.onNodeWithText("See and edit your Google Tasks alongside local ones.").assertExists()
    }

    @Test
    fun theStatesOfTheGoogleList() {
        var state by mutableStateOf(TasksState(loading = false, connection = Connection.Yes, refreshing = true, now = NOW))
        compose.setContent(themed { TasksScreen(state, {}, {}) })
        compose.onNodeWithContentDescription("Loading").assertExists()
        state = state.copy(refreshing = false, google = Loadable(null, null, Problem.Failed))
        compose.onNodeWithText("Google did not answer").assertExists()
        compose.onNodeWithText("Try again").assertExists()
        state = state.copy(online = false, google = Loadable(null, null, Problem.Offline))
        compose.onNodeWithText("No internet").assertExists()
        state = state.copy(google = Loadable(listOf(google("g", "Saved one")), NOW - 3 * 3_600_000, Problem.Offline))
        compose.onNodeWithText("Saved one").assertExists()
        compose.onNodeWithText("No internet. Last updated 3h ago").assertExists()
        state = state.copy(online = true, google = Loadable(emptyList(), NOW, null))
        compose.onNodeWithText("No Google tasks yet").assertExists()
        compose.onNodeWithText("Updated just now").assertExists()
        state = state.copy(connection = Connection.NoScope, picked = TaskList.Google)
        compose.onNodeWithText("See and edit your Google Tasks alongside local ones.").assertExists()
    }

    @Test
    fun aNewGoogleTaskSaysWhyItWasNotSaved() {
        google.has()
        show()
        waitFor("No Google tasks yet")
        tapAdd()
        waitFor("New task")
        field("Task").performTextInput("Book flights")
        google.problem = Problem.Offline
        online = false
        click("Add task")
        waitFor("No internet. Pick “Local” to save it on this device.")
        compose.onNodeWithText("Book flights").assertExists()
        google.problem = Problem.Failed
        online = true
        click("Add task")
        waitFor("Google did not save it. Try again or pick “Local”.")
        compose.onNode(hasText("Local") and hasAction(SemanticsActions.OnClick) and inDialog()).performClick()
        click("Add task")
        waitGone("What needs doing")
        assertEquals("Book flights", stored().single().title)
    }

    private fun inDialog() = androidx.compose.ui.test.hasAnyAncestor(androidx.compose.ui.test.isDialog())

    @Test
    fun aGoogleChangeThatIsRefusedSaysSo() {
        google.has(google("g1", "Reply to Maya"))
        google.problem = Problem.Offline
        show()
        waitFor("Reply to Maya")
        compose.onNodeWithContentDescription("Mark “Reply to Maya” as done").performClick()
        waitFor("Google did not save that change. Try again.")
        click("OK")
        waitGone("Google did not save")

        click("Reply to Maya")
        waitFor("Save changes")
        field("Task").performTextReplacement("Reply to Maya today")
        click("Save changes")
        waitFor("Google did not save that change. Try again.")
        compose.onNodeWithText("Edit task").assertExists()
        google.problem = null
        click("Save changes")
        waitGone("Change anything about it")
        // "today" is the due date, and the name stays as it was: only the date is sent.
        assertEquals("update g1 null|null|2027-01-01", google.calls.last())

        hold("Reply to Maya")
        click("Delete task")
        compose.waitUntil(10_000) { "remove g1" in google.calls }
        compose.onNodeWithText("Undo").assertDoesNotExist()
    }

    @Test
    fun pinningWaitsForTheCountdownScreens() {
        add("With a date", due = "2027-01-05")
        showLocal()
        waitFor("With a date")
        hold("With a date")
        compose.onNodeWithText("Count down to this").assert(SemanticsMatcher.keyIsDefined(SemanticsProperties.Disabled))
    }

    @Test
    fun everyControlHasANameAndTalkBackHasAButtonForTheOptions() {
        add("Named task", due = "2027-01-02")
        val state = TasksState(loading = false, connection = Connection.No, local = stored(), now = NOW)
        compose.setContent(themed { TasksScreen(state, {}, {}, optionButtons = true) })
        val controls = compose.onAllNodes(hasAction(SemanticsActions.OnClick)).fetchSemanticsNodes()
        assertTrue(controls.size >= 7)
        controls.forEach { node ->
            val said = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty().joinToString() +
                node.config.getOrNull(SemanticsProperties.Text).orEmpty().joinToString()
            assertTrue("no name: ${node.config}", said.isNotBlank())
        }
        compose.onNodeWithContentDescription("Options for “Named task”").performClick()
        compose.onNodeWithText("Delete task").assertExists()
    }

    // The pictures.

    private fun full(): TasksState {
        val local = listOf(
            Task("a", "Send the invoice", false, "2026-12-30", "The studio wants it with the hours on it", "local"),
            Task("b", "Buy oat milk", false, "2027-01-01", null, "local"),
            Task("c", "Book the dentist before the long weekend starts", false, "2027-01-05", null, "local"),
            Task("d", "Water the plants", false, null, null, "local"),
            Task("e", "Renew the library card", true, null, null, "local"),
        )
        return TasksState(
            loading = false, local = local, connection = Connection.Yes, picked = TaskList.Local,
            google = Loadable(listOf(google("g", "Reply to Maya")), NOW, null), now = NOW,
        )
    }

    private fun picture(name: String, state: TasksState) {
        compose.setContent(themed { TasksScreen(state, {}, {}, optionButtons = false) })
        compose.onRoot().captureRoboImage(
            "src/test/pictures/tasks-$name.png",
            RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
        )
    }

    @Test
    fun pictureFull() = picture("full-light", full())

    @Test
    fun pictureFullDark() {
        dark = true
        picture("full-dark", full())
    }

    @Test
    fun pictureEmpty() = picture("empty-light", TasksState(loading = false, connection = Connection.No, now = NOW))

    @Test
    fun pictureOffline() = picture(
        "offline-light",
        full().copy(
            picked = TaskList.Google,
            online = false,
            google = Loadable(
                listOf(google("g", "Reply to Maya", due = "2027-01-02"), google("h", "Plan the trip")),
                NOW - 3 * 3_600_000,
                Problem.Offline,
            ),
        ),
    )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi", fontScale = 2f)
    fun pictureLargeFont() = picture("full-font2-light", full())

    @Test
    @Config(qualifiers = "w700dp-h891dp-xhdpi")
    fun pictureWide() = picture("full-700-light", full())
}
