package me.undistracted.app

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import me.undistracted.app.expense.Deleted
import me.undistracted.app.expense.ExpenseAct
import me.undistracted.app.expense.ExpenseEntry
import me.undistracted.app.expense.ExpenseModel
import me.undistracted.app.expense.ExpensePage
import me.undistracted.app.expense.ExpenseScreen
import me.undistracted.app.expense.ExpenseState
import me.undistracted.app.expense.ListName
import me.undistracted.app.quick.QuickAdd
import me.undistracted.app.quick.DialogHostActivity
import me.undistracted.data.expense.expenses
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.newExpense
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Friday 2027-01-01, noon in UTC. */
private const val NOW = 1_798_804_800_000

private fun expense(n: Int, day: String, amount: Double, category: String, note: String = "", currency: String = "USD"): Expense {
    val at = LocalDate.parse(day).atTime(LocalTime.of(12, 0)).toInstant(ZoneOffset.UTC).toEpochMilli()
    return newExpense(amount, currency, category, note, null, at, ZoneId.of("UTC")) { "exp_${at}_a$n" }!!
}

private val SOME = listOf(
    expense(1, "2027-01-01", 12.5, "food", "Lunch"),
    expense(2, "2027-01-01", 4.0, "transport"),
    expense(3, "2026-12-31", 60.0, "groceries", "Weekly shop"),
    expense(4, "2026-12-30", 1250.0, "rent", "A longer note that has to wrap onto a second line of the row"),
    expense(5, "2026-12-29", 30.0, "entertainment"),
    expense(6, "2026-12-28", 500.0, "health", "Pharmacy", "NPR"),
)

private val FULL = ExpenseState(
    loading = false,
    lists = listOf(ListName("expense", SOME.size)),
    all = SOME,
    budgets = mapOf("week" to "2000"),
    now = NOW,
)

private val EMPTY = ExpenseState(loading = false, lists = listOf(ListName("expense", 0)), now = NOW)

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class ExpenseScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var state by mutableStateOf(FULL)
    private val acts = mutableListOf<ExpenseAct>()
    private val store = ViewModelStore()

    @After
    fun close() {
        store.clear()
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun show(first: ExpenseState) {
        state = first
        compose.setContent { UmTheme(Look.of(null), false) { Page { ExpenseScreen(state, acts::add) } } }
    }

    /** For what is not on screen: the rule only waits for what is drawn. */
    private fun until(check: () -> Boolean) {
        val end = System.currentTimeMillis() + 10_000
        while (!check()) {
            check(System.currentTimeMillis() < end) { "still not so" }
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(10)
        }
        compose.waitForIdle()
    }

    private fun button(text: String) = compose.onNode(hasText(text) and hasClickAction())

    private fun waitFor(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }

    private fun waitUntilGone(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isEmpty() }

    @Test
    fun totalsByDayAndTheBudget() {
        show(FULL)
        compose.onNodeWithText("$\u00A01,356.5").assertExists()
        compose.onNodeWithText("Budget $\u00A02,000").assertExists()
        compose.onNodeWithText("Left $\u00A0643.5").assertExists()
        compose.onNodeWithText("Today").assertExists()
        compose.onNodeWithText("$\u00A016.5").assertExists()
        compose.onNodeWithText("Yesterday").assertExists()

        state = FULL.copy(budgets = mapOf("week" to "1000"))
        compose.onNodeWithText("Left $\u00A0-356.5").assertExists()
    }

    @Test
    fun everyStateHasItsWords() {
        show(EMPTY)
        compose.onNodeWithText("No expenses yet").assertExists()
        button("Add expense").performClick()
        assertEquals(listOf<ExpenseAct>(ExpenseAct.Add), acts)

        state = FULL.copy(query = "zzz")
        compose.onNodeWithText("No results for “zzz”.").performScrollTo().assertExists()
        state = FULL.copy(category = "travel")
        compose.onNodeWithText("No Travel expenses.").assertExists()

        acts.clear()
        val many = (1..450).map { expense(it, "2027-01-01", 1.0, "food") }
        state = FULL.copy(all = many)
        compose.onNodeWithText("450 expenses saved. The computer keeps the newest 500. Export to keep a copy.").assertExists()
        button("Export").performClick()
        assertEquals(listOf<ExpenseAct>(ExpenseAct.Export), acts)
        state = FULL.copy(all = many.drop(1))
        button("Export").assertDoesNotExist()
    }

    @Test
    fun holdAndTheButtonOpenTheSameOptions() {
        show(FULL)
        val row = compose.onNode(hasText("Lunch") and hasClickAction())
        row.performTouchInput { longClick() }
        compose.onNodeWithText("Remove").performClick()
        compose.onNodeWithContentDescription("Options for Food & Drinks, $\u00A012.5").performClick()
        compose.onNodeWithText("Edit expense").performClick()
        row.performClick()
        val id = SOME[0].id
        assertEquals(listOf(ExpenseAct.Delete(id), ExpenseAct.Edit(id), ExpenseAct.Edit(id)), acts)
        val named = row.fetchSemanticsNode().config[SemanticsActions.CustomActions].map { it.label }
        assertEquals(listOf("Edit expense", "Remove"), named)
    }

    @Test
    fun everyControlHasAName() {
        show(FULL.copy(deleted = Deleted(SOME.take(1), false, 1)))
        val controls = compose.onAllNodes(hasClickAction()).fetchSemanticsNodes()
        assertTrue(controls.size > 5)
        for (node in controls) {
            val config = node.config
            val name = config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
                config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
            assertTrue("a control with no name: $config", name.any { it.isNotBlank() })
        }
    }

    /** One sheet: light, dark, empty, font 2.0 and 700 dp wide. */
    @Test
    @Config(qualifiers = "w2400dp-h900dp-xhdpi")
    fun picture() {
        compose.setContent {
            val density = LocalDensity.current.density
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame(FULL, dark = false)
                Frame(FULL, dark = true)
                Frame(EMPTY, dark = false)
                CompositionLocalProvider(LocalDensity provides Density(density, 2f)) { Frame(FULL, dark = false) }
                Frame(FULL.copy(deleted = Deleted(SOME.take(1), false, 1)), dark = false, width = 700)
            }
        }
        compose.mainClock.advanceTimeBy(1_000)
        compose.onRoot().captureRoboImage(
            "src/test/pictures/expense-screen.png",
            RoborazziOptions(
                compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f),
                recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5),
            ),
        )
    }

    @androidx.compose.runtime.Composable
    private fun Frame(shown: ExpenseState, dark: Boolean, width: Int = 411) {
        UmTheme(Look.of(null), dark) {
            Box(Modifier.width(width.dp).height(891.dp)) { Page { ExpenseScreen(shown) {} } }
        }
    }

    private val context = testContext()

    private fun workspace(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.current().id)
    }

    private fun saved(list: String = "expense") = runBlocking { workspace().expenses.of(list).now() }

    private fun page(): ExpenseModel {
        val factory = viewModelFactory {
            initializer { ExpenseModel(SavedStateHandle(), workspace(), context.graph.now, ZoneId::systemDefault) }
        }
        val model = ViewModelProvider(store, factory)[ExpenseModel::class.java]
        compose.setContent { UmTheme(Look.of(null), false) { Page { ExpensePage(model) {} } } }
        waitFor(hasContentDescription("Add expense"))
        return model
    }

    private fun add(amount: String, note: String) {
        compose.onNodeWithContentDescription("Add expense").performClick()
        waitFor(hasContentDescription("Amount"))
        compose.onNodeWithContentDescription("Amount").performTextInput(amount)
        compose.onNodeWithContentDescription("Note").performScrollTo().performTextInput(note)
        // The title and the button read the same.
        compose.onNode(hasText("Add expense") and hasClickAction() and hasAnyAncestor(isDialog())).performClick()
        waitUntilGone(hasContentDescription("Amount"))
    }

    @Test
    fun addEditDeleteAndUndo() {
        page()
        add("१२,५०", "Tea")
        waitFor(hasText("Tea"))
        val made = saved().single()
        assertEquals(12.5, made.amount!!, 0.0)
        assertEquals("food", made.category)
        assertEquals("USD", made.currency)
        assertTrue(Regex("exp_\\d+_[a-z0-9]{6}").matches(made.id))

        compose.onNode(hasText("Tea") and hasClickAction()).performClick()
        waitFor(hasText("Save changes"))
        compose.onNodeWithContentDescription("Amount").performTextReplacement("1,250")
        button("Rent").performScrollTo().performClick()
        button("Save changes").performClick()
        waitUntilGone(hasContentDescription("Amount"))
        val edited = saved().single()
        assertEquals(1250.0, edited.amount!!, 0.0)
        assertEquals("rent", edited.category)
        assertEquals(made.id, edited.id)
        assertEquals(made.createdAt, edited.createdAt)

        waitFor(hasContentDescription("Options for Rent, $\u00A01,250"))
        compose.onNodeWithContentDescription("Options for Rent, $\u00A01,250").performClick()
        compose.onNodeWithText("Remove").performClick()
        waitFor(hasText("Expense deleted."))
        assertTrue(saved().isEmpty())
        button("Undo").performClick()
        waitFor(hasText("Tea"))
        assertEquals(made.id, saved().single().id)
    }

    @Test
    fun settingsImportAndDeleteAll() {
        val model = page()
        compose.onNodeWithContentDescription("Expense settings").performClick()
        waitFor(hasContentDescription("Weekly budget"))
        compose.onNodeWithContentDescription("Weekly budget").performScrollTo().performTextInput("2,500")
        until { model.state.value.budgets["week"] == "2500" }
        button("Next: Import and export").performClick()
        button("Export CSV").assertExists()
        button("Done").performClick()

        val file = "Date,Amount,Currency,Category,Note\r\n2026-12-30,10,USD,food,\"a, b\"\r\n"
        compose.runOnUiThread { model.act(ExpenseAct.Read(file)) }
        waitFor(hasText("a, b"))

        compose.runOnUiThread { model.act(ExpenseAct.Read("Date,Amount,Currency,Category,Note\n2026-12-31,7,,rent,\n")) }
        waitFor(hasText("1 saved, 1 in the file"))
        assertEquals("a, b", saved().single().note)
        button("Replace").performClick()
        until { saved().singleOrNull()?.category == "rent" }
        waitUntilGone(hasText("1 saved, 1 in the file"))
        assertEquals("Date,Amount,Currency,Category,Note\n2026-12-31,7,USD,rent,\"\"", runBlocking { model.csv() })

        compose.onNodeWithContentDescription("Expense settings").performClick()
        button("Next: Import and export").performClick()
        button("Delete all expenses").performScrollTo().performClick()
        waitFor(hasText("All expenses deleted."))
        assertTrue(saved().isEmpty())
        button("Undo").performClick()
        until { saved().size == 1 }

        compose.runOnUiThread { model.act(ExpenseAct.Read("nothing")) }
        until { model.state.value.error == R.string.expense_error_empty }
    }

    @Test
    fun aFailureIsSaidOnThePageAndAnImportLeavesNoSettingsUnderTheQuestion() {
        val model = page()
        compose.runOnUiThread { model.act(ExpenseAct.Read("nothing")) }
        waitFor(hasText("OK"))
        button("OK").performClick()
        until { model.state.value.error == null }

        val file = "Date,Amount,Currency,Category,Note\n2026-12-30,10,USD,food,a\n"
        compose.runOnUiThread { model.act(ExpenseAct.Read(file)) }
        until { saved().size == 1 }
        compose.onNodeWithContentDescription("Expense settings").performClick()
        waitFor(hasContentDescription("Weekly budget"))
        compose.runOnUiThread { model.act(ExpenseAct.Read(file)) }
        waitFor(hasText("1 saved, 1 in the file"))
        waitUntilGone(hasContentDescription("Weekly budget"))
    }

    @Test
    fun aWidgetAddsToItsOwnListAndWhatWasTypedStays() {
        val intent = QuickAdd.dialog(context, "expense", instance = "expense_2")
        val controller = Robolectric.buildActivity(DialogHostActivity::class.java, intent).setup()
        waitFor(hasContentDescription("Amount"))
        compose.onNodeWithContentDescription("Amount").performTextInput("45")
        controller.recreate()
        waitFor(hasText("45"))
        compose.onNode(hasText("Add expense") and hasClickAction()).performClick()
        compose.waitUntil(10_000) { controller.get().isFinishing }
        assertEquals(45.0, saved("expense_2").single().amount!!, 0.0)
        assertTrue(saved().isEmpty())
    }

    @Test
    fun itIsARecordAndCanBeFound() {
        assertEquals(Place.Records, ExpenseEntry.place)
        val ws = workspace()
        runBlocking {
            ws.expenses.of("expense").add(SOME[0])
            val hit = ExpenseEntry.search(ws, "lun").first().single()
            assertEquals(SOME[0].id, hit.itemId)
            assertEquals("Lunch", hit.title)
            assertEquals("$\u00A012.5 · Jan 1, 2027", hit.detail)
            assertTrue(ExpenseEntry.search(ws, "").first().isEmpty())
        }
    }
}
