package me.undistracted.model.subscriptions

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import me.undistracted.testing.Fixtures
import org.junit.Test

class SubscriptionsFixtureTest {
    private fun str(c: Fixtures.Case, i: Int) = c.args[i].jsonPrimitive.content

    private fun subs(c: Fixtures.Case) = c.args[0].jsonArray.map { Subscription.read(it.jsonObject)!! }

    @Test
    fun nextRenewalDate() = Fixtures.run("subscriptions", "nextRenewalDate") { c ->
        JsonPrimitive(nextRenewalDate(str(c, 0), str(c, 1), str(c, 2)))
    }

    // The page-side version (dayjs) must give the same day.
    @Test
    fun nextRenewal() = Fixtures.run("subscriptions", "nextRenewal") { c ->
        JsonPrimitive(nextRenewalDate(str(c, 0), str(c, 1), str(c, 2)))
    }

    @Test
    fun formatIn() = Fixtures.run("subscriptions", "formatIn") { c -> JsonPrimitive(formatIn(c.args[0].jsonPrimitive.long)) }

    @Test
    fun billWords() = Fixtures.run("subscriptions", "billWords") { c -> JsonPrimitive(billWords(c.args[0].jsonPrimitive.long)) }

    @Test
    fun chipTone() = Fixtures.run("subscriptions", "chipTone") { c -> JsonPrimitive(chipTone(c.args[0].jsonPrimitive.long)) }

    @Test
    fun monthlyCost() = Fixtures.run("subscriptions", "monthlyCost") { c ->
        val s = Subscription.read(c.args[0].jsonObject)!!
        JsonPrimitive(monthlyCost(s.amount, s.cycle))
    }

    @Test
    fun totalsByCurrency() = Fixtures.run("subscriptions", "totalsByCurrency") { c ->
        JsonArray(
            totalsByCurrency(subs(c)).map {
                JsonObject(
                    mapOf(
                        "currency" to JsonPrimitive(it.currency),
                        "count" to JsonPrimitive(it.count),
                        "month" to JsonPrimitive(it.month),
                        "year" to JsonPrimitive(it.year),
                    ),
                )
            },
        )
    }

    @Test
    fun currenciesInUse() = Fixtures.run("subscriptions", "currenciesInUse") { c ->
        JsonArray(currenciesInUse(subs(c)).map { JsonPrimitive(it) })
    }

    @Test
    fun colorFor() = Fixtures.run("subscriptions", "colorFor") { c ->
        val s = Subscription.read(c.args[0].jsonObject)!!
        JsonPrimitive(colorFor(s.presetId, s.name))
    }
}
