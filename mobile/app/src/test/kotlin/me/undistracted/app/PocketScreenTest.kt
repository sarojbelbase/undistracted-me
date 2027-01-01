package me.undistracted.app

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.pocket.PocketAct
import me.undistracted.app.pocket.PocketModel
import me.undistracted.app.pocket.PocketPage
import me.undistracted.app.pocket.PocketScreen
import me.undistracted.app.pocket.PocketState
import me.undistracted.app.pocket.save
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.model.pocket.PocketItem
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** 2027-01-01 12:00 UTC. */
private const val NOW = 1_798_804_800_000
private const val HOUR = 3_600_000L

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class PocketScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var dark by mutableStateOf(false)
    private var opened: Workspace? = null
    private var ids = 0

    private val ws by lazy {
        val context = testContext()
        Workspace.open(context, "pocket-test", DeviceId(context), { NOW }, {}, {}).also { opened = it }
    }

    @After
    fun close() {
        opened?.close()
    }

    private fun themed(content: @Composable () -> Unit): @Composable () -> Unit = {
        UmTheme(Look.of(null), dark) { Page(content) }
    }

    private fun show() = compose.setContent(themed { PocketPage(ws) {} })

    private fun save(text: String, title: String = "", age: Long = HOUR) = runBlocking {
        ws.pocket.save(text, NOW - age, "p${++ids}", title)!!.item
    }

    private fun stored() = runBlocking { ws.pocket.liveNow() }

    private fun folders() = runBlocking { ws.pocket.folders.first() }

    private fun there(text: String) = compose.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isNotEmpty()

    private fun waitFor(text: String) = compose.waitUntil(10_000) { there(text) }

    private fun waitGone(text: String) = compose.waitUntil(10_000) { !there(text) }

    /** The records change on another thread. */
    private fun waitStored(check: () -> Boolean) = compose.waitUntil(10_000) {
        shadowOf(Looper.getMainLooper()).idle()
        check()
    }

    private fun click(text: String) = compose.onNodeWithText(text).performClick()

    private fun tap(name: String) = compose.onNodeWithContentDescription(name).performClick()

    private fun field(name: String) = compose.onNode(
        hasContentDescription(name) and SemanticsMatcher("takes text") { node ->
            node.config.any { it.key == SemanticsActions.SetText }
        },
    )

    private fun waitForName(name: String) = compose.waitUntil(10_000) {
        compose.onAllNodes(hasContentDescription(name)).fetchSemanticsNodes().isNotEmpty()
    }

    @Test
    fun addedMovedToAFolderDeletedAndUndone() {
        show()
        waitFor("Nothing saved yet.")
        tap("Save to Pocket")
        waitForName("Text or link")
        field("Text or link").performTextInput("https://example.com/read?utm_source=x")
        waitFor("Saved as a link")
        click("Save")
        waitStored { stored().size == 1 }
        assertEquals("link" to "https://example.com/read", stored().single().let { it.kind to it.text })

        waitForName("Options for “example.com”")
        tap("Options for “example.com”")
        click("Folders and type")
        waitForName("New folder")
        waitFor("Where this save goes")
        field("New folder").performTextInput("Reading")
        click("Save")
        waitStored { stored().single().folderIds.isNotEmpty() }
        assertEquals("Reading", folders().single().name)

        waitGone("Where this save goes")
        tap("Options for “example.com”")
        click("Delete")
        waitFor("Deleted.")
        assertTrue(stored().isEmpty())
        click("Undo")
        waitStored { stored().size == 1 }
    }

    @Test
    fun aFolderIsMadeRenamedDeletedAndBroughtBack() {
        save("Call the studio about the invoice.")
        show()
        waitFor("Call the studio")
        tap("New folder")
        waitForName("Folder name")
        field("Folder name").performTextInput("Work")
        click("Save")
        waitStored { folders().size == 1 }
        val id = folders().single().id
        runBlocking { ws.pocket.change("p1", "sentence", listOf(id), NOW) }

        waitFor("All saves (1)")
        click("All saves (1)")
        click("Work (1)")
        waitForName("Rename folder")
        tap("Rename folder")
        waitForName("Folder name")
        field("Folder name").performTextReplacement("Office")
        click("Save")
        waitStored { folders().single().name == "Office" }

        waitGone("Its name and its color")
        tap("Delete folder")
        waitFor("Folder deleted. Its saves stay.")
        assertTrue(folders().isEmpty())
        assertTrue(stored().single().folderIds.isEmpty())
        click("Undo")
        waitStored { folders().size == 1 && stored().single().folderIds == listOf(id) }
    }

    @Test
    fun holdingASaveGivesTheSameOptionsAsItsButton() {
        save("Book the train for Friday.")
        show()
        waitFor("Book the train")
        compose.onNodeWithText("Book the train for Friday.").performTouchInput { longClick() }
        compose.onNodeWithText("Delete").assertExists()
        compose.onNodeWithText("Copy").assertExists()
    }

    @Test
    fun unsavedTextSurvivesRotation() {
        val restore = StateRestorationTester(compose)
        restore.setContent(themed { PocketPage(ws) {} })
        waitFor("Nothing saved yet.")
        tap("Save to Pocket")
        waitForName("Text or link")
        field("Text or link").performTextInput("Half a thought")
        restore.emulateSavedInstanceStateRestore()
        waitFor("Half a thought")
        click("Save")
        waitStored { stored().singleOrNull()?.text == "Half a thought" }
        waitGone("Keep a link or a text for later")
    }

    @Test
    fun aFileIsReadInAndWrittenOut() {
        save("Kept before.")
        val model = PocketModel(ws.pocket, { NOW }, { ZoneId.of("UTC") })
        val file = model.example()
        model.act(PocketAct.Read(file))
        waitStored { stored().size == 4 && model.state.value.message?.added == 3 }
        val out = Json.parseToJsonElement(runBlocking { model.export() }) as JsonObject
        assertEquals(4, (out["items"] as JsonArray).size)
        model.act(PocketAct.Read("not a file"))
        waitStored { model.state.value.message?.words == R.string.pocket_error_format }
        model.act(PocketAct.DeleteAll)
        model.act(PocketAct.DeleteAll)
        waitStored { stored().isEmpty() }
    }

    @Test
    fun savesDeletedLongAgoGoWhenTheLibraryOpens() {
        save("Old and deleted.")
        runBlocking { ws.pocket.delete("p1") }
        PocketModel(ws.pocket, { NOW + 31 * 24 * HOUR }, { ZoneId.of("UTC") })
        waitStored { runBlocking { ws.pocket.snapshot() }.items.isEmpty() }
    }

    @Test
    fun everyControlHasAName() {
        compose.setContent(themed { PocketScreen(full().copy(filter = "folder:f1"), {}) })
        val controls = compose.onAllNodes(
            SemanticsMatcher("can be pressed") { node -> node.config.any { it.key == SemanticsActions.OnClick } },
        ).fetchSemanticsNodes()
        assertTrue(controls.size >= 7)
        controls.forEach { node ->
            val said = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty().joinToString() +
                node.config.getOrNull(SemanticsProperties.Text).orEmpty().joinToString()
            assertTrue("no name: ${node.config}", said.isNotBlank())
        }
    }

    // The pictures.

    private fun item(id: String, kind: String, text: String, age: Long, title: String = "", url: String = "", folder: String? = null) =
        PocketItem(
            id, kind, text, title, url.removePrefix("https://").substringBefore('/'), url, "",
            listOfNotNull(folder), NOW - age, NOW - age, null, JsonObject(emptyMap()),
        )

    private fun full() = PocketState(
        loading = false,
        now = NOW,
        folders = listOf(PocketFolder("f1", "Reading", "blue", 0, NOW, NOW, null, JsonObject(emptyMap()))),
        items = listOf(
            item("1", "link", "https://developer.mozilla.org", HOUR, "MDN Web Docs", "https://developer.mozilla.org", "f1"),
            item("2", "sentence", "Make distractions one tap further away.", 3 * HOUR, url = "https://example.com/focus"),
            item("3", "code", "const focus = () => undistract();", 26 * HOUR),
            item(
                "4", "paragraph",
                "An idea worth keeping: the best way to stay focused is to put the phone in another room and " +
                    "to write down the one thing you are going to do before you sit down.",
                3 * 24 * HOUR,
            ),
            item("5", "sentence", "किराना सूची: दाल, चामल, तेल, नुन र तरकारी।", 40 * 24 * HOUR),
        ),
    )

    private fun picture(name: String, state: PocketState) {
        compose.setContent(themed { PocketScreen(state, {}) })
        compose.onRoot().captureRoboImage(
            "src/test/pictures/pocket-$name.png",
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
    fun pictureEmpty() = picture("empty-light", PocketState(loading = false, now = NOW))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi", fontScale = 2f)
    fun pictureLargeFont() = picture("full-font2-light", full())

    @Test
    @Config(qualifiers = "w700dp-h891dp-xhdpi")
    fun pictureWide() = picture("full-700-light", full())
}
