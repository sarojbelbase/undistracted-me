package me.undistracted.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.ZoneId
import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import me.undistracted.app.pocket.PocketDialog
import me.undistracted.app.pocket.PocketModel
import me.undistracted.data.expense.expenses
import me.undistracted.data.pocket.pocket
import me.undistracted.data.profile.Account
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.data.tasks.tasks
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.expense.newExpense
import me.undistracted.model.pocket.MAX_TEXT_LENGTH
import me.undistracted.widgets.core.Bindings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val NOW = 1_798_804_800_000

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class ReviewFixesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val context = testContext()

    private fun active(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.current().id)
    }

    /** A second profile that is not the one in use. */
    private fun work(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.create("Work", "Blue", "briefcase", Account("test@example.com"))!!.id)
    }

    private fun spend(ws: Workspace, list: String, note: String) = runBlocking {
        val made = newExpense(5.0, "USD", "food", note, null, context.graph.now(), ZoneId.systemDefault()) { "exp_$note" }!!
        ws.expenses.of(list).add(made)
    }

    private fun there(text: String) = compose.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isNotEmpty()

    private fun until(check: () -> Boolean) = compose.waitUntil(10_000) {
        shadowOf(Looper.getMainLooper()).idle()
        check()
    }

    private fun widgetTap(feature: String, profile: String? = null, instance: String? = null) =
        ActivityScenario.launch<MainActivity>(
            Intent("me.undistracted.app.OPEN")
                .setClass(context, MainActivity::class.java)
                .putExtra("feature", feature)
                .apply {
                    if (profile != null) putExtra("profile", profile)
                    if (instance != null) putExtra("instance", instance)
                },
        )

    @Test
    fun aWidgetOpensItsOwnProfileAndList() {
        val ws = work()
        val list = runBlocking { Bindings.newList(ws, "expense", NOW) }
        spend(ws, "expense", "first")
        spend(ws, list, "second")
        widgetTap("expense", ws.profileId, list).use {
            until { there("second") }
            assertTrue(there("Profile: Work"))
            assertFalse(there("first"))
            // What is added goes where the widget points.
            compose.onNodeWithContentDescription("Add expense").performClick()
            until { compose.onAllNodes(hasContentDescription("Amount")).fetchSemanticsNodes().isNotEmpty() }
            compose.onNodeWithContentDescription("Amount").performTextInput("7")
            compose.onNode(hasText("Add expense") and hasClickAction()).performClick()
            until { runBlocking { ws.expenses.of(list).now().size == 2 } }
            assertTrue(runBlocking { active().expenses.of("expense").now().isEmpty() })
        }
    }

    @Test
    fun aWidgetOfTheFirstListOpensItThoughItIsEmpty() {
        val ws = active()
        val other = runBlocking { Bindings.newList(ws, "expense", NOW) }
        spend(ws, other, "elsewhere")
        widgetTap("expense", ws.profileId, "expense").use {
            until { there("No expenses yet") }
            assertFalse(there("Profile:"))
        }
    }

    @Test
    fun pocketAndTasksShowTheProfileOfTheWidget() {
        val ws = work()
        runBlocking {
            ws.pocket.add(
                me.undistracted.app.pocket.newItem("kept at work", NOW, "p1")!!.first,
                true,
            )
            ws.tasks.add("task at work", NOW, { "t1" })
        }
        widgetTap("pocket", ws.profileId).use {
            until { there("kept at work") }
            assertTrue(there("Profile: Work"))
        }
        widgetTap("tasks", ws.profileId).use {
            until { there("task at work") }
            assertTrue(there("Profile: Work"))
        }
    }

    @Test
    fun anUnknownProfileOrListIsIgnored() {
        spend(active(), "expense", "mine")
        widgetTap("expense", "gone", "nothing").use {
            until { there("mine") }
            assertFalse(there("Profile:"))
        }
        assertFalse(context.databaseList().any { "gone" in it })
    }

    @Test
    fun anUndoNeverLandsInAnotherProfile() {
        val mine = active()
        val ws = work()
        spend(mine, "expense", "mine")
        spend(ws, "expense", "theirs")
        widgetTap("expense").use {
            until { there("mine") }
            compose.onNodeWithContentDescription("Options for Food & Drinks, $\u00A05").performClick()
            compose.onNodeWithText("Remove").performClick()
            until { there("Expense deleted.") }
            runBlocking { context.graph.profiles.open(ws.profileId) }
            until { there("theirs") }
            assertFalse(there("Expense deleted."))
        }
        assertEquals(listOf("exp_theirs"), runBlocking { ws.expenses.of("expense").now().map { it.id } })
    }

    @Test
    fun aRotationInTheMiddleOfASaveLeavesSaveUsable() {
        val ws = Workspace.open(context, "review-test", DeviceId(context), { NOW }, {}, {})
        val restore = StateRestorationTester(compose)
        restore.setContent { UmTheme(Look.of(null), false) { Page { PocketDialog(ws, null) {} } } }
        until { compose.onAllNodes(hasContentDescription("Text or link")).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithContentDescription("Text or link").performTextInput("Half done")
        val held = CountDownLatch(1)
        val release = CountDownLatch(1)
        // An edit that stays open, so the save has to wait.
        val writer = thread {
            runBlocking {
                ws.edits.edit {
                    held.countDown()
                    release.await()
                }
            }
        }
        held.await()
        try {
            compose.onNodeWithText("Save").performClick()
            compose.waitForIdle()
            restore.emulateSavedInstanceStateRestore()
        } finally {
            release.countDown()
            writer.join()
        }
        // The save was not cut in half by the dialog going away.
        until { runBlocking { ws.pocket.liveNow().any { it.text == "Half done" } } }
        until { runCatching { compose.onNodeWithText("Save").assertIsEnabled() }.isSuccess }
        ws.close()
    }

    @Test
    fun pasteStopsAtOnePastTheLimit() {
        val ws = active()
        context.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText("x", "a".repeat(15_000)))
        compose.setContent { UmTheme(Look.of(null), false) { Page { PocketDialog(ws, null) {} } } }
        until { compose.onAllNodes(hasContentDescription("Text or link")).fetchSemanticsNodes().isNotEmpty() }
        repeat(3) { compose.onNodeWithText("Paste").performScrollTo().performClick() }
        val text = compose.onNodeWithContentDescription("Text or link").fetchSemanticsNode()
            .config[SemanticsProperties.EditableText].text
        assertEquals(MAX_TEXT_LENGTH + 1, text.length)
    }

    @Test
    fun aPocketFileIsReadAndWrittenAwayFromTheMainThread() {
        val used = AtomicInteger()
        val work = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                used.incrementAndGet()
                Dispatchers.Default.dispatch(context, block)
            }
        }
        val ws = active()
        val model = PocketModel(ws.pocket, { NOW }, { ZoneId.of("UTC") }, work)
        runBlocking { model.export() }
        val exported = used.get()
        assertTrue(exported > 0)
        model.act(me.undistracted.app.pocket.PocketAct.Read(model.example()))
        until { runBlocking { ws.pocket.liveItems.first().size == 3 } }
        assertTrue(used.get() > exported)
    }

    @Test
    fun cloudBackupNeedsEncryption() {
        val parser = context.resources.getXml(me.undistracted.data.R.xml.data_extraction_rules)
        var flag = false
        while (parser.next() != org.xmlpull.v1.XmlPullParser.END_DOCUMENT) {
            if (parser.eventType == org.xmlpull.v1.XmlPullParser.START_TAG && parser.name == "cloud-backup") {
                flag = parser.getAttributeBooleanValue(null, "disableIfNoEncryptionCapabilities", false)
            }
        }
        assertTrue(flag)
    }
}
