package me.undistracted.model.expense

import java.time.ZoneId
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import me.undistracted.model.time.getPeriodBounds
import me.undistracted.model.time.onDay
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ExpenseFixtureTest {
    private fun expensesAt(c: Fixtures.Case, i: Int): List<Expense> =
        c.args[i].jsonArray.map { checkNotNull(Expense.read(it.jsonObject)) { "an expense needs an id" } }

    private fun text(c: Fixtures.Case, i: Int): String = c.args[i].jsonPrimitive.content

    @Test
    fun toCsv() = Fixtures.run("expense", "toCSV") { c ->
        JsonPrimitive(toCSV(c.args[0].jsonArray.map { it.jsonObject }, c.zone))
    }

    @Test
    fun readCsv() = Fixtures.run("expense", "readCSV") { c ->
        val read = readCSV(c.args[0].jsonPrimitive.content, c.args.getOrNull(1)?.jsonPrimitive?.content, c.zone) { Fixtures.RANDOM_SUFFIX }
        buildJsonObject {
            put("expenses", JsonArray(read.expenses))
            read.error?.let { put("error", it) }
        }
    }

    @Test
    fun periodBounds() = Fixtures.run("expense", "getPeriodBounds") { c ->
        val bounds = getPeriodBounds(c.args[0].jsonPrimitive.content, c.args[1].jsonPrimitive.int, c.now, c.zone)
        buildJsonObject {
            put("start", Fixtures.date(bounds.start))
            put("end", Fixtures.date(bounds.end))
        }
    }

    @Test
    fun startOfDay() = Fixtures.run("expense", "startOfDay") { c ->
        JsonPrimitive(startOfDay(c.args[0].jsonPrimitive.int, c.now, c.zone))
    }

    @Test
    fun endOfDay() = Fixtures.run("expense", "endOfDay") { c ->
        JsonPrimitive(endOfDay(c.args[0].jsonPrimitive.int, c.now, c.zone))
    }

    @Test
    fun startOfWeek() = Fixtures.run("expense", "startOfWeek") { c ->
        JsonPrimitive(startOfWeek(c.args.getOrNull(0)?.jsonPrimitive?.content ?: "monday", c.now, c.zone))
    }

    @Test
    fun startOfMonth() = Fixtures.run("expense", "startOfMonth") { c ->
        JsonPrimitive(startOfMonth(c.now, c.zone))
    }

    @Test
    fun startOfYear() = Fixtures.run("expense", "startOfYear") { c ->
        JsonPrimitive(startOfYear(c.now, c.zone))
    }

    @Test
    fun startOf() = Fixtures.run("expense", "startOf") { c ->
        JsonPrimitive(startOf(text(c, 0), text(c, 1), c.now, c.zone))
    }

    @Test
    fun dailyTotals() = Fixtures.run("expense", "dailyTotals") { c ->
        val days = dailyTotals(expensesAt(c, 0), c.args[1].jsonPrimitive.content.toLong(), c.args[2].jsonPrimitive.content.toLong(), c.zone)
        JsonArray(days.map { d -> buildJsonObject { put("date", Fixtures.date(d.date)); put("value", d.value) } })
    }

    @Test
    fun monthlyTotals() = Fixtures.run("expense", "monthlyTotals") { c ->
        val months = monthlyTotals(expensesAt(c, 0), c.args[1].jsonPrimitive.content.toLong(), c.args[2].jsonPrimitive.content.toLong(), c.zone)
        JsonArray(months.map { m ->
            buildJsonObject { put("date", Fixtures.date(m.date)); put("value", m.value); put("label", m.label) }
        })
    }

    @Test
    fun computeSummary() = Fixtures.run("expense", "computeSummary") { c ->
        val s = computeSummary(expensesAt(c, 0), text(c, 1), text(c, 2), text(c, 3), c.now, c.zone)
        buildJsonObject {
            put("total", s.total)
            put("byCategory", JsonArray(s.byCategory.map { buildJsonObject { put("category", it.category); put("total", it.total) } }))
            put("count", s.count)
        }
    }

    @Test
    fun computeDayComparison() = Fixtures.run("expense", "computeDayComparison") { c ->
        val d = computeDayComparison(expensesAt(c, 0), text(c, 1), c.now, c.zone)
        buildJsonObject {
            put("today", buildJsonObject { put("total", d.today.total); put("count", d.today.count) })
            put("yesterday", buildJsonObject { put("total", d.yesterday.total); put("count", d.yesterday.count) })
            put("pctChange", d.pctChange)
            put("maxForBar", d.maxForBar)
        }
    }

    @Test
    fun inCurrency() = Fixtures.run("expense", "inCurrency") { c ->
        JsonArray(inCurrency(expensesAt(c, 0), text(c, 1)).map { it.json })
    }

    @Test
    fun getCategoryInfo() = Fixtures.run("expense", "getCategoryInfo") { c ->
        val info = categoryInfo(text(c, 0))
        buildJsonObject { put("id", info.id); put("label", info.label); put("description", info.description) }
    }

    @Test
    fun amountsKeepTwoDecimalsAsToFixedDoes() {
        assertEquals(0.3, roundAmount(0.1 + 0.2), 0.0)
        assertEquals(1.0, roundAmount(1.005), 0.0) // 1.005 is a little under in binary, so 1.00
        assertEquals(1.13, roundAmount(1.125), 0.0) // a tie goes up, as toFixed does
        assertEquals(0.0, roundAmount(0.004), 0.0)
    }

    @Test
    fun newExpenseNeedsAnAmountAboveZeroAndACategory() {
        val now = 1798800000000L
        val id = { "exp_1_abcdef" }
        assertNull(newExpense(0.0, "NPR", "food", "", null, now, ZoneId.of("UTC"), id))
        assertNull(newExpense(-4.0, "NPR", "food", "", null, now, ZoneId.of("UTC"), id))
        assertNull(newExpense(Double.NaN, "NPR", "food", "", null, now, ZoneId.of("UTC"), id))
        assertNull(newExpense(5.0, "NPR", "", "", null, now, ZoneId.of("UTC"), id))
    }

    @Test
    fun newExpenseCutsTheNoteAndLeavesOutAnEmptyOne() {
        val now = 1798800000000L
        val zone = ZoneId.of("Asia/Kathmandu")
        val long = newExpense(5.0, null, "food", "  ${"n".repeat(150)}  ", null, now, zone) { "exp_1" }!!
        assertEquals(100, long.note!!.length)
        val none = newExpense(5.0, null, "food", "   ", null, now, zone) { "exp_1" }!!
        assertNull(none.note)
        assertEquals(now, none.createdAt)
        assertEquals(onDay("2027-01-05", now, zone), newExpense(5.0, null, "food", "", "2027-01-05", now, zone) { "exp_1" }!!.createdAt)
    }

    // The extension keeps these two. No register can hold them, so the app leaves the lines out.
    @Test
    fun anAmountThatIsNotFiniteIsNoAmount() {
        val zone = ZoneId.of("UTC")
        val file = "Date,Amount,Currency,Category,Note\n2027-01-01,Infinity,NPR,food\n2027-01-01,1e999,NPR,food\n2027-01-01,5,NPR,food"
        assertEquals(1, readCSV(file, "NPR", zone) { "abcdef" }.expenses.size)
        assertNull(newExpense(Double.POSITIVE_INFINITY, "NPR", "food", "", null, 1798800000000L, zone) { "exp_1" })
    }

    @Test
    fun fiveThousandRowsSurviveTheFile() {
        val zone = ZoneId.of("Asia/Kathmandu")
        val rows = (0 until 5000).map { i ->
            buildJsonObject {
                put("id", "exp_${i}_abcdef")
                put("amount", 1.0 + i % 7)
                put("currency", "NPR")
                put("category", "food")
                put("note", "row \"$i\", a")
                put("createdAt", 1798800000000L + i * 60_000L)
            }
        }
        val read = readCSV(toCSV(rows, zone), "NPR", zone) { "abcdef" }
        assertNull(read.error)
        assertEquals(5000, read.expenses.size)
    }
}
