package me.undistracted.data.real

import org.junit.Assert.assertEquals
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.occasions.occasions
import me.undistracted.model.occasions.Occasion

/** Special days added by hand, against the extension. */
class OccasionsReal : RealFeature {
    private fun item(id: String, name: String) = Occasion(id, name, "birthday", 1, 5, "manual", JsonObject(emptyMap()))

    private suspend fun stored(world: RealWorld) = (world.readJson("birthdays_manual") as JsonArray)
        .map { (it as JsonObject).getValue("id").let { id -> (id as JsonPrimitive).content } to (it["name"] as JsonPrimitive).content }

    override suspend fun check(world: RealWorld) {
        val repo = world.phone.occasions

        repo.save(item("manual_1", "Asha"))
        repo.save(item("manual_2", "Ram"))
        world.sync()
        assertEquals(listOf("manual_1" to "Asha", "manual_2" to "Ram"), stored(world))

        world.writeJson(
            "birthdays_manual",
            JsonArray(
                listOf(
                    obj("id" to str("manual_2"), "name" to str("Ram"), "type" to str("anniversary"), "month" to JsonPrimitive(12), "day" to JsonPrimitive(25), "_source" to str("manual")),
                    obj("id" to str("manual_1"), "name" to str("Asha Shrestha"), "type" to str("birthday"), "month" to JsonPrimitive(1), "day" to JsonPrimitive(5), "_source" to str("manual")),
                ),
            ),
        )
        world.sync()
        assertEquals(listOf("manual_2" to "Ram", "manual_1" to "Asha Shrestha"), repo.now().map { it.id to it.name })
    }
}
