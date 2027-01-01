package me.undistracted.widgets

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isOn
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.notes.notes
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.widgets.core.AUTO
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.core.WidgetSettingsPage
import android.content.Intent
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.ApiClient
import me.undistracted.data.net.Online
import me.undistracted.data.tasks.TasksData
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.RuntimeEnvironment

private val BUILT = listOf("clock", "dateToday", "progress", "notes", "tasks", "expense", "pocket")

class WidgetSettingsTest : SettingsTest() {

    // The table of the plan, section 2.2: one case a row.

    @Test
    fun clockTimeFormat() {
        page("clock")
        pick("Time format", "24-hour")
        assertEquals(mapOf("ws/clock/format" to "\"24h\""), written("ws/"))
        pick("Time format", "12-hour")
        settle { stored("ws/")["ws/clock/format"] == "\"12h\"" }
    }

    @Test
    fun dateCalendar() {
        page("dateToday")
        pick("Calendar", "Nepali (BS)")
        assertEquals(mapOf("ws/dateToday/language" to "\"ne\""), written("ws/"))
        pick("Calendar", "English (AD)")
        settle { stored("ws/")["ws/dateToday/language"] == "\"en\"" }
    }

    @Test
    fun progressPeriodAndCalendar() {
        page("progress")
        pick("Period", "Week")
        assertEquals(mapOf("ws/progress/period" to "\"week\""), written("ws/"))
        pick("Calendar", "Nepali (BS)")
        settle { stored("ws/")["ws/progress/calendar"] == "\"bs\"" }
        assertEquals(2, stored("ws/").size)
    }

    @Test
    fun notesInNoteMode() {
        page("notes")
        pick("Calendar", "English (AD)")
        assertEquals(mapOf("ws/notes/dateFormat" to "\"gregorian\""), written("ws/"))
        compose.onNodeWithContentDescription("Weather").performClick()
        settle { stored("ws/")["ws/notes/showWeather"] == "false" }
        compose.onNodeWithContentDescription("Clock and date").performClick()
        settle { stored("ws/")["ws/notes/showClock"] == "false" }
        // The calendar only names the date, so it is locked without one.
        ready(hasContentDescription("Turn on Clock and date", substring = true))
        assertEquals(3, stored("ws/").size)
    }

    @Test
    fun expenseCurrencyPeriodAndBudget() {
        page("expense")
        open("Currency")
        compose.onNode(hasText("NPR ·", substring = true) and SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).performClick()
        assertEquals(mapOf("ws/expense/currency" to "\"NPR\""), written("ws/"))
        pick("Track by", "Month")
        settle { stored("ws/")["ws/expense/timeRange"] == "\"month\"" }
        ready(hasContentDescription("Monthly budget"))
        compose.onNodeWithContentDescription("Monthly budget").performTextInput("1,500")
        settle { stored("ws/")["ws/expense/monthBudget"] == "\"1500\"" }
        assertEquals(3, stored("ws/").size)
    }

    @Test
    fun expenseFilesStayInTheApp() {
        page("expense")
        compose.onNodeWithText("Import, export and delete").performClick()
        assertEquals(listOf("expense"), opened)
    }

    @Test
    fun pocketPrefs(): Unit = runBlocking {
        ws.pocket.saveFolder(PocketFolder("f1", "पढ्ने", "blue", 1, 1, 1, null, JsonObject(emptyMap())))
        page("pocket")
        // The folders load after the page and push the rows below them down.
        ready(hasContentDescription("New saves go to"))
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Fold long code").performScrollTo().performClick()
        assertEquals(mapOf("pm/wrapCode" to "true"), written("pm/"))
        select("New saves go to", "पढ्ने")
        settle { stored("pm/")["pm/defaultFolderId"] == "\"f1\"" }
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun pickingTheDefaultWritesNothing() {
        page("progress")
        pick("Period", "Day")
        pick("Calendar", "Follow Settings")
        quiet()
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun aValueStoredByTheExtensionIsNotRewritten() {
        runBlocking { ws.settings.setWidget("dateToday", "language", JsonPrimitive("gregorian")) }
        page("dateToday")
        pick("Calendar", "English (AD)")
        quiet()
        assertEquals(mapOf("ws/dateToday/language" to "\"gregorian\""), stored("ws/"))
    }

    @Test
    fun colorIsLockedInPaper() {
        page("clock")
        ready(hasContentDescription("Only Retro gives each widget its own color", substring = true))
        compose.onNodeWithContentDescription("Only Retro gives each widget its own color", substring = true).performClick()
        compose.onNodeWithText("Change style").performClick()
        assertEquals(1, styles)
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun colorIsOpenInRetro() {
        runBlocking { ws.settings.setApp("cardStyle", JsonPrimitive("retro")) }
        page("clock")
        settle { compose.onAllNodesWithContentDescription("Only Retro", substring = true).fetchSemanticsNodes().isEmpty() }
        compose.onNodeWithContentDescription("Automatic").performClick()
        quiet()
        assertTrue(stored("ws/").isEmpty())
        compose.onNodeWithContentDescription("Coral").performClick()
        assertEquals(mapOf("ws/clock/retroColor" to "\"coral\""), written("ws/"))
    }

    private fun bound(id: Int, type: String, instance: String = type, local: String = "{}") =
        bindings.put(BindingRow(id, type, "home", instance, local))

    @Test
    fun aWidgetThatIsNotPlacedHasNoPhoneRows() {
        page("expense")
        compose.onNodeWithText("On this phone").assertDoesNotExist()
    }

    @Test
    fun oneProfileHasNoProfileRow() {
        bound(1, "expense")
        page("expense", 1)
        ready(hasText("On this phone"))
        compose.onNodeWithContentDescription("Profile").assertDoesNotExist()
    }

    @Test
    fun anotherProfileBindsAgainAndTheOldListIsUntouched() {
        people = listOf(profile("home", "Home"), profile("work", "काम"))
        val work = Workspace.open(context, "work", DeviceId(context) { "bbbbbbbbbbbb" }, { now }, {}, {})
        others["work"] = work
        runBlocking { ws.settings.setWidget("expense", "currency", JsonPrimitive("NPR")) }
        bound(1, "expense", local = "{\"hide\":true}")
        page("expense", 1)
        val before = runBlocking { registers() }
        select("Profile", "काम")
        settle { bindings.get(1)!!.profileId == "work" }
        assertEquals("expense", bindings.get(1)!!.instanceId)
        assertEquals("{\"hide\":true}", bindings.get(1)!!.local)
        assertEquals(before, runBlocking { registers() })
    }

    @Test
    fun showsBindsAnotherList() {
        runBlocking { instance("expense", "expense"); instance("expense_1_abcd", "expense") }
        bound(1, "expense", local = "{\"auto\":true}")
        page("expense", 1)
        open("Shows")
        compose.onNodeWithText("Expenses 2", substring = true).performClick()
        settle { bindings.get(1)!!.instanceId == "expense_1_abcd" }
        assertEquals("{}", bindings.get(1)!!.local)
    }

    @Test
    fun itsOwnSettingsMakesOneListEvenWithADoubleTap() {
        runBlocking { instance("clock", "clock") }
        bound(1, "clock")
        page("clock", 1)
        open("Same settings as")
        val tap = compose.onNodeWithText("Its own settings").fetchSemanticsNode().config[SemanticsActions.OnClick].action!!
        compose.runOnUiThread {
            tap()
            tap()
        }
        settle { bindings.get(1)!!.instanceId != "clock" }
        quiet()
        assertEquals(2, runBlocking { Bindings.instances(ws, "clock") }.size)
        assertTrue(bindings.get(1)!!.instanceId.startsWith("clock_"))
    }

    @Test
    fun hideStaysOnThePhone() {
        bound(1, "expense", local = AUTO.toString())
        page("expense", 1)
        ready(hasContentDescription("Hide the amounts"))
        compose.onNodeWithContentDescription("Hide the amounts").performClick()
        settle { bindings.get(1)!!.local == "{\"hide\":true}" }
        assertTrue(stored("ws/").isEmpty())
        ready(hasContentDescription("Hide the amounts") and isOn())
        compose.onNodeWithContentDescription("Hide the amounts").performClick()
        settle { bindings.get(1)!!.local == "{}" }
    }

    // TasksData is one for the whole process, and other tests connect it with an account.
    private fun signedOut() {
        val offline = object : Online {
            override fun isOnline() = false
        }
        val tokens = object : GoogleTokens {
            override suspend fun token(profileId: String, renew: Boolean): TokenState = TokenState.SignedOut
            override suspend fun signIn(): TokenState = TokenState.SignedOut
            override suspend fun ask(profileId: String, scope: String): TokenState = TokenState.SignedOut
            override suspend fun fromScreen(data: Intent?): TokenState = TokenState.SignedOut
        }
        TasksData.connect({ ApiClient(offline, "1.0") }, { tokens }, { now }) { false }
    }

    @Test
    fun tasksShowsOneOfTheTwoListsOnThisPhone() {
        signedOut()
        bound(1, "tasks")
        page("tasks", 1)
        // Without an account there is nothing of Google to pick.
        ready(hasContentDescription("Sign in to use Google Tasks", substring = true))
        assertTrue(stored("ws/").isEmpty())
    }

    @Test
    fun aPickedNoteIsKeptOnThePhone(): Unit = runBlocking {
        val notes = ws.notes("notes")
        notes.save("n1", "किराना सूची\nदाल", null)
        notes.save("n2", "Second note", null)
        bound(1, "notes")
        page("notes", 1)
        val first = notes.now().first { it.text.startsWith("Second") }
        select("Which note", "Second note")
        settle { bindings.get(1)!!.local == "{\"note\":\"${first.id}\"}" }
        assertTrue(stored("ws/").isEmpty())
    }

    // Large type, a narrow phone and Devanagari keep every control on the page and large enough.
    @Test
    fun largeTypeHidesNoControl() {
        RuntimeEnvironment.setFontScale(2f)
        try {
            people = listOf(profile("home", "Home"), profile("work", "कार्यालयको धेरै लामो प्रोफाइल नाम"))
            runBlocking { ws.notes("notes").save("n1", "एकदमै लामो टिपोटको पहिलो लाइन जुन सकिँदैन", null) }
            BUILT.forEachIndexed { i, type -> bound(i + 1, type) }
            val source = source()
            compose.setContent {
                UmTheme(Look("paper", "light", "Cocoa", "nord"), false) {
                    // Scrolls, or what is below the screen gets no height at all.
                    Column(Modifier.width(320.dp).verticalScroll(rememberScrollState())) {
                        BUILT.forEachIndexed { i, type -> WidgetSettingsPage(type, i + 1, source, { _, _ -> }, {}) }
                    }
                }
            }
            settle { compose.onAllNodesWithText("On this phone").fetchSemanticsNodes().size == BUILT.size }
            compose.waitForIdle()
            val controls = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).fetchSemanticsNodes()
            assertTrue("${controls.size}", controls.size > 30)
            for (node in controls) {
                // Not the bounds: those are empty for what is below the screen.
                val (w, h) = node.size
                val x = node.positionInRoot.x
                assertTrue("${node.config}: $x ${node.size}", x >= 0 && x + w <= 320f && h >= 47 && w >= 47)
            }
        } finally {
            RuntimeEnvironment.setFontScale(1f)
        }
    }

    // The seven pages side by side, in Paper light at 411 dp.
    @Test
    fun picture() {
        signedOut()
        RuntimeEnvironment.setQualifiers("+w1680dp-h2400dp")
        runBlocking {
            ws.settings.setWidget("clock", "timezones", kotlinx.serialization.json.JsonArray(listOf(JsonPrimitive("Asia/Tokyo"))))
        }
        BUILT.forEachIndexed { i, type -> bound(i + 1, type) }
        val source = source()
        content {
            UmTheme(Look("paper", "light", "Cocoa", "nord"), false) {
                FlowRow(Modifier.fillMaxSize().background(UmTheme.colors.pageBg), maxItemsInEachRow = 4) {
                    BUILT.forEachIndexed { i, type ->
                        Column(Modifier.width(411.dp).padding(16.dp), Arrangement.spacedBy(8.dp)) {
                            Text(type, style = UmTheme.type.heading)
                            WidgetSettingsPage(type, i + 1, source, { _, _ -> }, {})
                        }
                    }
                }
            }
        }
        settle { compose.onAllNodesWithText("On this phone").fetchSemanticsNodes().size >= 5 }
        quiet()
        compose.onNode(isRoot()).captureRoboImage("src/test/pictures/settings-pages.png")
    }
}
