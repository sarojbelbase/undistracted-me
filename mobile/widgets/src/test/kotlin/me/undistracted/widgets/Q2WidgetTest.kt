package me.undistracted.widgets

import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.expense.expenses
import me.undistracted.model.expense.Expense
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.expense.ExpenseWidget
import org.junit.Ignore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestApp::class)
class Q2WidgetTest : CoreTest() {
    private val at = Instant.parse("2027-01-01T12:00:00Z").toEpochMilli()

    private fun spend(id: String, amount: Double?) = runBlocking {
        ws.expenses.of("expense").add(Expense(id, amount, "USD", "food", null, at, JsonObject(emptyMap())))
    }

    /** The extension stores `null` for an amount JSON cannot hold, and sync brings it here. */
    @Ignore("Q2: blocker an expense with a null amount stops the widget from drawing")
    @Test
    fun aSyncedEntryWithoutAnAmountDoesNotBreakTheWidget() {
        spend("exp_1", 5.0)
        spend("exp_2", null)
        val data = runBlocking {
            ExpenseWidget.data(ws, WidgetKey("expense", "home", "expense", JsonObject(emptyMap())), at, ZoneId.of("UTC"))
        }
        assertEquals("$\u00A05", data.total.full)
    }

    @Ignore("Q2: major a new list takes the first list out of widget setup")
    @Test
    fun aNewListDoesNotHideTheFirstOne() = runBlocking {
        spend("exp_1", 5.0)
        Bindings.newList(ws, "expense", at)
        val offered = Bindings.instances(ws, "expense")
        assertTrue("the setup screen offers only $offered", "expense" in offered)
    }
}
