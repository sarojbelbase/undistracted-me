package me.undistracted.data.real

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.pocket.pocket
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.model.pocket.PocketItem

/** Pocket items, folders and a preference, against the extension. */
class PocketReal : RealFeature {
    private val at = 1_800_000_000_000L

    private fun item(id: String, text: String) = PocketItem(
        id = id,
        kind = "sentence",
        text = text,
        title = "",
        host = "",
        sourceUrl = "",
        favicon = "",
        folderIds = emptyList(),
        createdAt = at,
        updatedAt = at,
        deletedAt = null,
        json = JsonObject(emptyMap()),
    )

    private fun extensionItem(id: String, text: String) = obj(
        "id" to str(id),
        "kind" to str("sentence"),
        "text" to str(text),
        "title" to str(""),
        "host" to str(""),
        "sourceUrl" to str(""),
        "favicon" to str(""),
        "folderIds" to JsonArray(emptyList()),
        "createdAt" to JsonPrimitive(at),
        "updatedAt" to JsonPrimitive(at),
        "deletedAt" to JsonNull,
    )

    private suspend fun stored(world: RealWorld) = (world.read("pocket:items") as JsonArray).map { it as JsonObject }

    private fun idOf(o: JsonObject) = (o.getValue("id") as JsonPrimitive).content

    private fun textOf(o: JsonObject) = (o.getValue("text") as JsonPrimitive).content

    override suspend fun check(world: RealWorld) {
        val repo = world.phone.pocket

        // The phone saves two; the extension has both, the newest first.
        repo.add(item("1", "First"))
        repo.add(item("2", "Second"))
        world.sync()
        assertEquals(listOf("2" to "Second", "1" to "First"), stored(world).map { idOf(it) to textOf(it) })

        // The extension changes one; the phone shows it.
        world.write("pocket:items", JsonArray(listOf(extensionItem("3", "From the computer"), extensionItem("1", "First edited"))))
        world.sync()
        assertEquals(listOf("3" to "From the computer", "1" to "First edited"), repo.liveNow().map { it.id to it.text })

        // A delete on the phone leaves the item in the extension's list, with a deletedAt time.
        repo.delete("1")
        world.sync()
        val gone = stored(world).single { idOf(it) == "1" }
        assertNotNull((gone["deletedAt"] as JsonPrimitive).takeIf { it !is JsonNull })
        assertEquals(listOf("3"), repo.liveNow().map { it.id })

        // A folder made on the phone is the extension's folder list.
        repo.saveFolder(PocketFolder("f1", "Reading", "blue", 0, at, at, null, JsonObject(emptyMap())))
        world.sync()
        val folders = world.read("pocket:folders") as JsonArray
        assertEquals("Reading", ((folders.single() as JsonObject)["name"] as JsonPrimitive).content)
        assertNull(repo.folders.first().firstOrNull { it.deletedAt != null })
    }
}
