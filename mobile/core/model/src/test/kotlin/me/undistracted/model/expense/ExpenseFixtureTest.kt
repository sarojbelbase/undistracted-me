package me.undistracted.model.expense

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put
import me.undistracted.model.time.getPeriodBounds
import me.undistracted.testing.Fixtures
import org.junit.Test

class ExpenseFixtureTest {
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
}
