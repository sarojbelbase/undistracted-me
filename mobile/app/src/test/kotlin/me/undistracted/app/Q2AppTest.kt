package me.undistracted.app

import android.os.Looper
import android.os.Parcel
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import java.time.ZoneId
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.expense.ExpenseScreen
import me.undistracted.app.expense.ExpenseState
import me.undistracted.app.expense.defaultList
import me.undistracted.app.notes.NoteModel
import me.undistracted.app.notes.htmlToNote
import me.undistracted.app.pocket.PocketAct
import me.undistracted.app.pocket.PocketModel
import me.undistracted.data.expense.expenses
import me.undistracted.data.notes.notes
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.newExpense
import me.undistracted.widgets.core.Bindings
import org.junit.Ignore
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val NOW = 1_798_804_800_000

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class Q2AppTest {
    private val store = ViewModelStore()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val ws by lazy {
        val context = testContext()
        Workspace.open(context, "q2", DeviceId(context), { NOW }, {}, {})
    }

    @After
    fun close() {
        store.clear()
        idle()
        ws.close()
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idleFor(10, TimeUnit.MILLISECONDS)

    private fun until(check: () -> Boolean) {
        repeat(500) {
            idle()
            if (check()) return
            Thread.sleep(10)
        }
        assertTrue("timed out", check())
    }

    private fun editor(handle: SavedStateHandle, list: String?, item: String?): NoteModel {
        val model = NoteModel(handle, scope, { ws }, list, item, { {} }, { NOW }, File(testContext().noBackupFilesDir, "drafts"))
        store.put("note $item", model)
        until { model.state.value.ready }
        return model
    }

    /** Android ends an app whose saved state does not fit in one transaction of 1 MB. */
    @Test
    fun aLongNoteCanGoToTheBackground() {
        runBlocking { ws.notes("notes").save("big", "word ".repeat(60_000), null) }
        val handle = SavedStateHandle()
        editor(handle, "notes", "big")
        val parcel = Parcel.obtain()
        parcel.writeBundle(handle.savedStateProvider().saveState())
        val size = parcel.dataSize()
        parcel.recycle()
        assertTrue("saved state is $size bytes", size < 500_000)
    }

    @Test
    fun aLongNoteThatWasNotSavedSurvivesTheEndOfTheProcess() {
        runBlocking { ws.notes("notes").save("big", "word", null) }
        val handle = SavedStateHandle()
        val typed = "unsaved ".repeat(40_000)
        editor(handle, "notes", "big").text.edit { replace(0, length, typed) }
        val kept = handle.savedStateProvider().saveState()
        val again = editor(SavedStateHandle.createHandle(kept, null), "notes", "big")
        assertEquals(typed, again.text.text.toString())
    }

    /** The first widget was removed on the computer. The app shortcut "new note" names no list. */
    @Ignore("Q2: major a new note goes to a removed list that no widget shows")
    @Test
    fun aNewNoteFromTheShortcutGoesToAListThatAWidgetShows() {
        val other = runBlocking {
            ws.notes("notes").save("old", "old", null)
            val made = Bindings.newList(ws, "notes", NOW)
            val first = JsonObject(mapOf("id" to JsonPrimitive("notes"), "type" to JsonPrimitive("notes")))
            ws.edits.edit { put("w/notes", first) }
            ws.edits.edit { remove("w/notes") }
            made
        }
        val model = editor(SavedStateHandle(), null, null)
        model.text.edit { replace(0, length, "Buy stamps") }
        model.flush()
        until { runBlocking { (ws.notes("notes").now() + ws.notes(other).now()).any { it.text == "Buy stamps" } } }
        assertEquals(listOf("Buy stamps"), runBlocking { ws.notes(other).now().map { it.text } })
    }

    @Test
    fun deletingANoteThatWasEmptiedFirstRemovesIt() {
        runBlocking {
            ws.notes("notes").save("a", "first", null)
            ws.notes("notes").save("b", "second", null)
        }
        val model = editor(SavedStateHandle(), "notes", "b")
        model.text.edit { replace(0, length, "") }
        var done = false
        model.delete { done = true }
        until { done }
        assertEquals(listOf("first"), runBlocking { ws.notes("notes").now().map { it.text } })
    }

    @Test
    fun aSecondExpenseListDoesNotTakeThePlaceOfTheFirst() = runBlocking {
        val first = newExpense(5.0, "USD", "food", "", null, NOW, ZoneId.of("UTC")) { "exp_1" }!!
        ws.expenses.of("expense").add(first)
        Bindings.newList(ws, "expense", NOW)
        assertEquals("expense", defaultList(ws))
    }

    /** The id "~" is the place of the order of the list. */
    @Test
    fun anImportedItemWithTheIdOfTheOrderIsStillAnItem() {
        val model = PocketModel(ws.pocket, { NOW }, { ZoneId.of("UTC") })
        store.put("pocket", model)
        model.act(PocketAct.Read("""{"items":[{"id":"~","kind":"sentence","text":"tilde"}]}"""))
        until { model.state.value.message != null }
        assertEquals(listOf("tilde"), runBlocking { ws.pocket.liveNow().map { it.text } })
    }

    /** The extension stores `null` for an amount JSON cannot hold, and sync brings it here. */
    @Test
    fun aSyncedExpenseWithoutAnAmountDoesNotCloseTheScreen() {
        val bad = Expense("exp_1", null, "USD", "food", null, NOW, JsonObject(emptyMap()))
        val state = ExpenseState(loading = false, all = listOf(bad), now = NOW)
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup()
        activity.get().setContent { UmTheme(Look.of(null), false) { ExpenseScreen(state) {} } }
        idle()
        activity.pause().stop().destroy()
    }

    @Test
    fun pastedPageWithVeryDeepNestingDoesNotCrash() {
        val note = htmlToNote("<div>".repeat(30_000) + "x" + "</div>".repeat(30_000))
        assertEquals("x", note)
    }
}
