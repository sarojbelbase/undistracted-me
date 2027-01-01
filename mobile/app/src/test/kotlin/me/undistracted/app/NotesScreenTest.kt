package me.undistracted.app

import android.content.ClipData
import android.content.ClipboardManager
import android.os.Bundle
import android.os.Looper
import android.os.Parcel
import android.view.inputmethod.EditorInfo
import androidx.activity.ComponentActivity
import androidx.activity.ComponentDialog
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.InterceptPlatformTextInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.PlatformTextInputMethodRequest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import me.undistracted.app.notes.EditorState
import me.undistracted.app.notes.NoteField
import me.undistracted.app.notes.NoteEditorScreen
import me.undistracted.app.notes.NoteHistory
import me.undistracted.app.notes.NotesEntry
import me.undistracted.app.notes.NotesScreen
import me.undistracted.app.notes.NotesState
import me.undistracted.app.notes.rowOf
import me.undistracted.app.quick.DialogHostActivity
import me.undistracted.app.quick.QuickAdd
import me.undistracted.data.notes.NoteRepo
import me.undistracted.data.google.UserInfo
import me.undistracted.data.notes.notes
import me.undistracted.data.profile.SignIn
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.notes.Note
import org.junit.Assert.assertEquals
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowDialog

private val field = hasContentDescription("Note")

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class NotesScreenTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val context = testContext()
    private val opened = mutableListOf<ActivityController<out ComponentActivity>>()

    // A window left open can move what a later test draws by a pixel.
    @After
    fun close() {
        opened.forEach { runCatching { it.pause().stop().destroy() } }
        idle()
    }

    private fun home() = runBlocking { context.graph.profiles.workspace("home") }

    private fun repo(list: String = "notes"): NoteRepo = home().notes(list)

    private fun stored(list: String = "notes") = runBlocking { repo(list).now().map { it.text } }

    private fun seed(vararg texts: String, list: String = "notes") = runBlocking {
        texts.forEachIndexed { i, text -> repo(list).save("n$i", text, null) }
    }

    private fun idle(ms: Long = 0) {
        shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
        compose.waitForIdle()
    }

    private fun until(check: () -> Boolean) = compose.waitUntil(10_000) {
        shadowOf(Looper.getMainLooper()).idle()
        check()
    }

    private fun there(matcher: SemanticsMatcher) = compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()

    private fun waitFor(text: String) = until { there(hasText(text, substring = true)) }

    private fun text(): String = compose.onNode(field).fetchSemanticsNode().config[SemanticsProperties.EditableText].text

    private fun waitForText(text: String) = until { there(field) && text() == text }

    private fun ready() = until { there(field) && there(hasContentDescription("Bold")) && there(field and SemanticsMatcher.keyIsDefined(SemanticsActions.SetText)) }

    private fun type(text: String) = compose.onNode(field).performTextInput(text)

    private fun tap(name: String) = compose.onNodeWithContentDescription(name).performClick()

    private fun shell(): ActivityController<ComponentActivity> {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().also { opened += it }
        activity.get().setContentView(
            ComposeView(activity.get()).apply {
                setContent {
                    UmTheme(Look.of(null), false) { AppNav(listOf(NotesEntry), Tab.Records) { context.graph.workspace } }
                }
            },
        )
        return activity
    }

    private fun openList() {
        shell()
        compose.onNodeWithText("Notes").performClick()
        waitFor("New note")
    }

    private fun dialog(item: String? = null, instance: String? = null): ActivityController<DialogHostActivity> {
        val intent = QuickAdd.dialog(context, "notes", instance = instance, item = item)
        return Robolectric.buildActivity(DialogHostActivity::class.java, intent).setup().also {
            opened += it
            ready()
        }
    }

    @Test
    fun emptyThenAddEditDeleteAndUndo() {
        openList()
        waitFor("No notes yet")

        compose.onNodeWithText("New note").performClick()
        ready()
        type("Shopping")
        type("\n- milk")
        type("\n")
        assertEquals("Shopping\n- milk\n- ", text())
        type("bread")
        tap("Back to Notes")
        until { stored() == listOf("Shopping\n- milk\n- bread") }
        waitFor("milk · bread")

        compose.onNodeWithText("Shopping").performClick()
        waitForText("Shopping\n- milk\n- bread")
        compose.onNode(field).performTextReplacement("Shopping list")
        // Autosave, with the screen still open.
        idle(2_100)
        until { stored() == listOf("Shopping list") }
        tap("Back to Notes")

        // The last note is emptied, not removed.
        waitFor("Shopping list")
        compose.onNodeWithText("Shopping list").performTouchInput { longClick() }
        compose.onNodeWithText("Delete note").performClick()
        until { stored() == listOf("") }
        waitFor("No notes yet")
        compose.onNodeWithText("Undo").performClick()
        until { stored() == listOf("Shopping list") }
        waitFor("Shopping list")
    }

    @Test
    fun deleteFromTheEditorComesBackInItsPlaceAndTheBarGoes() {
        seed("one", "two", "three")
        openList()
        waitFor("three")
        compose.onNodeWithText("two").performClick()
        waitForText("two")
        tap("Delete note")
        until { stored() == listOf("one", "three") }
        waitFor("Note deleted")
        compose.onNodeWithText("Undo").performClick()
        until { stored() == listOf("one", "two", "three") }

        val actions = compose.onNodeWithText("three").fetchSemanticsNode().config[SemanticsActions.CustomActions]
        compose.runOnUiThread { actions.single().action() }
        until { stored() == listOf("one", "two") }
        compose.mainClock.advanceTimeBy(7_000)
        idle(7_000)
        until { !there(hasText("Undo")) }
    }

    @Test
    fun searchFindsInTheWholeText() {
        seed("alpha\nhidden word", "beta")
        seed("gamma", list = "notes_1_abcd")
        openList()
        waitFor("List 2")
        compose.onNodeWithContentDescription("Search").performTextInput("HIDDEN")
        until { !there(hasText("beta")) && there(hasText("alpha")) }
        compose.onNodeWithContentDescription("Search").performTextReplacement("zzz")
        waitFor("No notes found")
    }

    @Test
    fun openingAndClosingWritesNothing() {
        seed("# Kept\n\n**as it is**  ")
        val before = runBlocking { repo().registerNow("n0") }
        openList()
        waitFor("Kept")
        compose.onNodeWithText("Kept").performClick()
        waitForText("# Kept\n\n**as it is**  ")
        idle(3_000)
        tap("Back to Notes")
        waitFor("New note")
        compose.onNodeWithText("New note").performClick()
        ready()
        tap("Back to Notes")
        idle(3_000)
        assertEquals(before, runBlocking { repo().registerNow("n0") })
        assertEquals(1, stored().size)
    }

    @Test
    fun aChangeFromElsewhereShowsWhenNothingIsUnsaved() {
        seed("here")
        dialog("n0")
        waitForText("here")
        runBlocking { repo().save("n0", "there", repo().registerNow("n0")) }
        waitForText("there")
        assertEquals(listOf("there"), stored())
    }

    @Test
    fun aChangeFromElsewhereWithUnsavedTextKeepsBoth() {
        seed("start")
        dialog("n0")
        waitForText("start")
        compose.onNode(field).performTextReplacement("mine")
        compose.waitForIdle()
        runBlocking { repo().save("n0", "theirs", repo().registerNow("n0")) }
        idle(2_100)
        waitFor("both are kept")
        until { stored().sorted() == listOf("mine", "theirs") }
        // The editor shows what this note now holds.
        until { text() == runBlocking { repo().now().first { it.id == "n0" }.text } }
    }

    @Test
    fun savesBeforeARound() {
        seed("start")
        dialog("n0")
        waitForText("start")
        compose.onNode(field).performTextReplacement("unsent")
        compose.waitForIdle()
        val engine = context.graph.engine
        runBlocking { SignIn(context.graph.profiles).finish(UserInfo("Test Person", "test@example.com", null)) }
        // The round itself fails here without Google. What is typed is saved before it.
        kotlin.concurrent.thread { runBlocking { engine.sync("home") } }
        until { stored() == listOf("unsent") }
    }

    @Test
    fun buttonsUndoAndRedo() {
        seed("word")
        dialog("n0")
        waitForText("word")
        tap("Bold")
        assertEquals("**word**", text())
        tap("Undo")
        assertEquals("word", text())
        tap("Redo")
        assertEquals("**word**", text())
        tap("Checklist")
        assertEquals("- [ ] **word**", text())
        tap("Undo")
        tap("Undo")
        assertEquals("word", text())
    }

    @Test
    fun aLinkIsAskedFor() {
        seed("see ")
        dialog("n0")
        waitForText("see ")
        tap("Link")
        compose.onNodeWithContentDescription("Web address").performTextInput("not one")
        compose.onNodeWithText("That is not a web address").assertExists()
        compose.onNodeWithContentDescription("Web address").performTextReplacement("example.com")
        compose.onNodeWithContentDescription("Text").performTextInput("this")
        compose.onNodeWithText("Save link").performClick()
        until { "[this](https://example.com)" in text() }
    }

    @Test
    fun pastedFormattedTextBecomesSigns() {
        dialog()
        context.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newHtmlText("x", "Bold item", "<ul><li><b>Bold</b> item</li></ul>"))
        compose.onNode(field).performSemanticsAction(SemanticsActions.PasteText)
        waitForText("- **Bold** item")
    }

    @OptIn(ExperimentalComposeUiApi::class)
    @Test
    fun devanagariComposedByTheKeyboardStaysAsTyped() {
        var request: PlatformTextInputMethodRequest? = null
        val text = TextFieldState()
        val controller = Robolectric.buildActivity(ComponentActivity::class.java).setup().also { opened += it }
        val activity = controller.get()
        activity.setContentView(
            ComposeView(activity).apply {
                setContent {
                    UmTheme(Look.of(null), false) {
                        InterceptPlatformTextInput({ asked, next ->
                            request = asked
                            next.startInputMethod(asked)
                        }) {
                            NoteField(text, NoteHistory { 0 }, ready = true)
                        }
                    }
                }
            },
        )
        // A field asks for the keyboard only in a window that has focus.
        controller.windowFocusChanged(true)
        compose.onNode(field).performClick()
        until { request != null }
        compose.runOnUiThread {
            val keyboard = request!!.createInputConnection(EditorInfo())
            keyboard.setComposingText("न", 1)
            keyboard.setComposingText("ने", 1)
            keyboard.setComposingText("- नेपा", 1)
            keyboard.commitText("- नेपाल", 1)
            // Enter from the keyboard goes on with the list, also right after composing.
            keyboard.commitText("\n", 1)
            keyboard.setComposingText("**मा", 1)
            keyboard.finishComposingText()
            // An open keyboard connection changes how later tests are laid out.
            keyboard.closeConnection()
        }
        waitForText("- नेपाल\n- **मा")
    }

    @Test
    fun aNewNoteGoesToTheListOfTheWidget() {
        val controller = dialog(instance = "notes_1_abcd")
        type("from a widget")
        compose.onNodeWithText("Done").performClick()
        until { controller.get().isFinishing }
        until { stored("notes_1_abcd") == listOf("from a widget") }
    }

    @Test
    fun aNoteOfAnotherListIsFound() {
        seed("far", list = "notes_1_abcd")
        dialog("n0")
        waitForText("far")
    }

    @Test
    fun backSavesWhatWasTyped() {
        val controller = dialog()
        type("quick")
        compose.runOnUiThread { (ShadowDialog.getLatestDialog() as ComponentDialog).onBackPressedDispatcher.onBackPressed() }
        until { controller.get().isFinishing }
        until { stored() == listOf("quick") }
    }

    @Test
    fun typedTextSurvivesRotation() {
        val controller = dialog()
        type("not saved yet")
        controller.recreate()
        waitForText("not saved yet")
        controller.pause()
        until { stored() == listOf("not saved yet") }
        assertEquals(1, stored().size)
    }

    @Test
    fun typedTextSurvivesTheEndOfTheProcessAsOneNote() {
        val first = dialog()
        type("kept")
        val saved = Bundle()
        first.saveInstanceState(saved).pause().stop().destroy()
        val parcel = Parcel.obtain()
        parcel.writeBundle(saved)
        parcel.setDataPosition(0)
        val restored = parcel.readBundle(javaClass.classLoader)!!
        parcel.recycle()
        Robolectric.buildActivity(DialogHostActivity::class.java, QuickAdd.dialog(context, "notes")).setup(restored)
        waitForText("kept")
        type(" more")
        idle(2_100)
        until { stored() == listOf("kept more") }
    }

    @Test
    fun everyControlHasAName() {
        seed("one", "two")
        openList()
        waitFor("two")
        named()
        compose.onNodeWithText("one").performClick()
        waitForText("one")
        named()
    }

    private fun named() {
        val nodes = compose.onAllNodes(hasClickAction()).fetchSemanticsNodes()
        assertTrue(nodes.isNotEmpty())
        for (node in nodes) {
            val names = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
                node.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
            assertTrue("a control without a name: ${node.config}", names.any { it.isNotBlank() })
        }
    }

    @Test
    fun searchOfTheAppFindsNotes() {
        seed("Shopping\nmilk")
        val hits = runBlocking {
            NotesEntry.search(home(), "MILK").first()
        }
        assertEquals(listOf("n0" to "Shopping"), hits.map { it.itemId to it.title })
    }
}

/**
 * One sheet: the list and the editor in the states the feature has. Notes need no internet. The
 * density is that of the other pictures: the paper grain is kept between tests of one run.
 */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w1680dp-h1480dp-xhdpi")
class NotesPicturesTest {
    @get:Rule
    val compose = androidx.compose.ui.test.junit4.v2.createAndroidComposeRule<ComponentActivity>()

    private val notes = listOf(
        "Launch checklist\n\nConfirm **pricing** page copy\nRecord the 60 second demo",
        "Groceries\n- [x] milk\n- [ ] rice\n- [ ] tomatoes",
        "नेपाल भ्रमण\nकाठमाडौं र पोखरा",
        "\nA line with no title, long enough that it has to be cut at the end of the row because it does not fit",
    ).mapIndexed { i, text -> rowOf("notes", Note("$i", text, 0), "Untitled note") }

    private val full = NotesState(lists = listOf(notes))

    private val open = "Launch checklist\n\n## Before Friday\n- [x] Confirm **pricing** page copy\n- [ ] Record the *60 second* demo\n" +
        "> Ship small, ==then fix==\n1. Ask for `three` quotes\nsee https://example.com"

    @Composable
    private fun Cell(width: Dp, dark: Boolean = false, font: Float = 1f, content: @Composable () -> Unit) {
        val density = LocalDensity.current.density
        CompositionLocalProvider(LocalDensity provides Density(density, font)) {
            UmTheme(Look.of(null), dark) { Box(Modifier.size(width, 732.dp).clipToBounds()) { Page(content) } }
        }
    }

    @Composable
    private fun Editor() = NoteEditorScreen(
        TextFieldState(open), NoteHistory { 0 }, EditorState(ready = true, canUndo = true),
    ) {}

    @Test
    fun sheet() {
        compose.setContent {
            Column {
                Row {
                    Cell(411.dp) { NotesScreen(full, {}) {} }
                    Cell(411.dp, dark = true) { NotesScreen(full, {}) {} }
                    Cell(411.dp) { NotesScreen(NotesState(lists = emptyList()), {}) {} }
                    Cell(411.dp, font = 2f) { NotesScreen(full, {}) {} }
                }
                Box(Modifier.height(8.dp).width(1.dp))
                Row {
                    Cell(411.dp) { Editor() }
                    Cell(411.dp, dark = true) { Editor() }
                    Cell(700.dp) { NotesScreen(full.copy(undo = 1), {}) {} }
                }
            }
        }
        compose.onRoot().captureRoboImage(
            "src/test/pictures/notes.png",
            RoborazziOptions(
                compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f),
                // The repo keeps every picture for good, so it is kept small.
                recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5),
            ),
        )
    }
}
