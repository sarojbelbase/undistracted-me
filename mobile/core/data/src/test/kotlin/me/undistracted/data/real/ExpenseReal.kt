package me.undistracted.data.real

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.expense.ExpenseList
import me.undistracted.data.expense.expenses
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.newExpense
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull

/**
 * Expenses, against the extension: what the phone stores for each expense equals what the
 * extension's own readLocal gives for it, and the order is the extension's list order.
 */
class ExpenseReal : RealFeature {
    private val zone = ZoneId.of("Asia/Kathmandu")
    private val at = 1_800_000_000_000L
    private val widget = "w1"
    private val key = "expense_data_$widget"
    private var seq = 0

    private fun newId() = "exp_${++seq}_abcdef"

    private fun make(amount: Double, currency: String?, category: String, note: String, date: String? = null, now: Long = at): Expense =
        checkNotNull(newExpense(amount, currency, category, note, date, now, zone, ::newId))

    /** Two days before [at], as a day of the device. */
    private fun twoDaysBefore(): String = LocalDate.ofInstant(Instant.ofEpochMilli(at), zone).minusDays(2).toString()

    /** After a sync: the extension's list has the phone's expenses, in the same order, with the same stored objects. */
    private suspend fun RealWorld.agree(list: ExpenseList) {
        sync()
        val local = local()
        val live = list.now()
        val extensionOrder = (readJson(key) as JsonArray).map { (it as JsonObject)["id"] as JsonPrimitive }.map { it.content }
        assertEquals("order of the extension's list", live.map { it.id }, extensionOrder)

        val regs = phone.regs.tableNow("x/$widget/")
        for (e in live) {
            val path = "x/$widget/${e.id}"
            assertNotNull("the extension reads ${e.id}", local[path])
            assertEquals("the stored object of ${e.id}", regs.getValue(path).value, local[path])
        }
        val extensionIds = local.keys.filter { it.startsWith("x/$widget/") }.map { it.removePrefix("x/$widget/") }.toSet()
        assertEquals("the extension has the phone's live expenses and no others", live.map { it.id }.toSet(), extensionIds)
    }

    override suspend fun check(world: RealWorld) {
        val list = world.phone.expenses.of(widget)

        // Added: with a note and a currency, without both, and one dated two days back.
        val lunch = make(12.5, "NPR", "food", "Lunch")
        val bare = make(7.25, null, "transport", "", now = at + 1_000)
        val older = make(3.5, "NPR", "groceries", "", date = twoDaysBefore())
        list.add(lunch)
        list.add(bare)
        list.add(older)
        world.agree(list)

        // Edited: a new amount, and a note cleared.
        list.update(lunch.id, amount = 13.5, note = "", zone = zone)
        world.agree(list)
        assertNull(list.now().single { it.id == lunch.id }.note)

        // Edited to an older day: it moves below the ones after it.
        list.update(bare.id, date = twoDaysBefore(), zone = zone)
        world.agree(list)

        // Deleted: gone from the extension's list too.
        val taken = checkNotNull(list.delete(bare.id))
        world.agree(list)

        // Put back, in its place.
        list.restore(taken)
        world.agree(list)
    }
}
