package me.undistracted.data.expense

import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import me.undistracted.data.store.StoreTestBase
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.newExpense
import me.undistracted.sync.Merge
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ExpenseRepoTest : StoreTestBase() {
    private var seq = 0

    private val zone: ZoneId = ZoneId.of("Asia/Kathmandu")
    private val widget = "w1"
    private val day = 86_400_000L

    private fun newId() = "exp_${++seq}_abcdef"

    private fun make(amount: Double, category: String = "food", note: String = "", date: String? = null): Expense =
        checkNotNull(newExpense(amount, "NPR", category, note, date, now, zone, ::newId))

    /** The same fields, without the stored object, so two reads compare. */
    private fun Expense.fields() = copy(json = JsonObject(emptyMap()))

    private suspend fun ExpenseList.ids(): List<String> = now().map { it.id }

    @Test
    fun `a number that is not finite is never written`() = runBlocking {
        val ws = open()
        for (bad in listOf(Double.POSITIVE_INFINITY, Double.NaN)) {
            val edit = runCatching { ws.edits.edit { put("x/$widget/e", buildJsonObject { put("amount", bad) }) } }
            assertTrue("$bad", edit.isFailure)
        }
        assertTrue(ws.regs.tableNow("x/$widget/").isEmpty())
    }

    @Test
    fun `save then read gives the same expense`() = runBlocking {
        val ws = open()
        val list = ws.expenses.of(widget)
        val saved = make(12.5, note = "Lunch")
        list.add(saved)
        assertEquals(listOf(saved), list.now().map { it.fields() })
    }

    @Test
    fun `the stored object has the fields of the extension and no more`() = runBlocking {
        val ws = open()
        val list = ws.expenses.of(widget)
        val saved = make(12.5, note = "Lunch")
        list.add(saved)
        val path = "x/$widget/${saved.id}"
        val expected = buildJsonObject {
            put("id", saved.id)
            put("amount", 12.5)
            put("currency", "NPR")
            put("category", "food")
            put("note", "Lunch")
            put("createdAt", now)
        }
        assertEquals(expected, ws.regs.tableNow("x/$widget/").getValue(path).value)
    }

    @Test
    fun `a field this app does not know stays after an edit`() = runBlocking {
        val ws = open()
        val list = ws.expenses.of(widget)
        val saved = make(5.0)
        list.add(saved)
        val path = "x/$widget/${saved.id}"
        ws.edits.edit { put(path, JsonObject((get(path) as JsonObject) + ("futureField" to JsonPrimitive("kept")))) }
        now++
        list.update(saved.id, amount = 7.0, zone = zone)
        val stored = ws.regs.tableNow("x/$widget/").getValue(path).value as JsonObject
        assertEquals(JsonPrimitive("kept"), stored["futureField"])
        assertEquals(JsonPrimitive(7.0), stored["amount"])
    }

    @Test
    fun `an edit keeps the id, the currency and the time of day`() = runBlocking {
        val list = open().expenses.of(widget)
        val saved = make(5.0)
        list.add(saved)
        now += 3 * day
        list.update(saved.id, date = "2027-01-20", zone = zone)
        val after = list.now().single()
        assertEquals(saved.id, after.id)
        assertEquals("NPR", after.currency)
        assertEquals(saved.createdAt!! % day, after.createdAt!! % day)
        assertEquals(
            java.time.Instant.ofEpochMilli(after.createdAt!!).atZone(zone).toLocalDate().toString(),
            "2027-01-20",
        )
    }

    @Test
    fun `an edit that changes nothing writes nothing`() = runBlocking {
        val ws = open()
        val list = ws.expenses.of(widget)
        val saved = make(5.0, note = "Tea")
        list.add(saved)
        val before = edited
        list.update(saved.id, amount = 5.0, category = "food", note = "Tea", zone = zone)
        assertEquals(before, edited)
    }

    @Test
    fun `an amount of 0 is not saved`() = runBlocking {
        val list = open().expenses.of(widget)
        val saved = make(5.0)
        list.add(saved)
        list.update(saved.id, amount = 0.0, zone = zone)
        assertEquals(5.0, list.now().single().amount!!, 0.0)
    }

    @Test
    fun `remove then restore brings it back in place`() = runBlocking {
        val list = open().expenses.of(widget)
        val a = make(1.0)
        list.add(a)
        now++
        val b = make(2.0)
        list.add(b)
        now++
        val c = make(3.0)
        list.add(c)
        val before = list.ids()
        val taken = list.delete(b.id)!!
        now++
        list.restore(taken)
        assertEquals(before, list.ids())
    }

    @Test
    fun `adding with an older date writes the order list`() = runBlocking {
        val ws = open()
        val list = ws.expenses.of(widget)
        val today = make(10.0)
        list.add(today)
        now++
        val yesterday = make(20.0, date = java.time.LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), zone).minusDays(1).toString())
        list.add(yesterday)
        assertEquals(listOf(today.id, yesterday.id), list.now().map { it.id })
        now++
        val twoDaysAgo = make(30.0, date = java.time.LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), zone).minusDays(2).toString())
        list.add(twoDaysAgo)
        val middle = make(40.0, date = java.time.LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), zone).minusDays(1).toString())
        list.add(middle)
        assertEquals(listOf(today.id, middle.id, yesterday.id, twoDaysAgo.id), list.now().map { it.id })
        val stored = ws.regs.tableNow("x/$widget/").getValue("x/$widget/${Merge.ORDER}").value
        assertEquals(JsonArray(listOf(today.id, middle.id, yesterday.id, twoDaysAgo.id).map(::JsonPrimitive)), stored)
    }

    @Test
    fun `the phone keeps every expense, past the 500 the extension keeps`() = runBlocking {
        val list = open().expenses.of(widget)
        repeat(510) {
            now++
            list.add(make(1.0))
        }
        assertEquals(510, list.now().size)
    }

    @Test
    fun `clear all takes every expense out`() = runBlocking {
        val list = open().expenses.of(widget)
        list.add(make(1.0))
        list.add(make(2.0))
        list.clearAll()
        assertTrue(list.now().isEmpty())
    }

    @Test
    fun `another widget has its own list`() = runBlocking {
        val repo = open().expenses
        repo.of(widget).add(make(1.0))
        assertTrue(repo.of("w2").now().isEmpty())
    }
}
