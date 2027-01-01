package me.undistracted.data.real

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.notes.SaveResult
import me.undistracted.data.notes.notes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue

/** Notes against the extension: a draft saved on a note that changed keeps both texts. */
class NotesReal : RealFeature {
    private val key = "widget_instances"

    private fun content(e: JsonElement?) = (e as JsonPrimitive).content

    private suspend fun stored(world: RealWorld): List<JsonObject> {
        val state = (world.readJson(key) as JsonObject).getValue("state") as JsonObject
        val own = (state.getValue("widgetSettings") as JsonObject).getValue("notes") as JsonObject
        return (own.getValue("notes") as JsonArray).map { it as JsonObject }
    }

    private suspend fun texts(world: RealWorld) = stored(world).map { content(it["text"]) }

    /** The extension's user types [text] into the first note. */
    private suspend fun typeOnComputer(world: RealWorld, text: String) {
        val all = world.readJson(key) as JsonObject
        val state = all.getValue("state") as JsonObject
        val settings = state.getValue("widgetSettings") as JsonObject
        val own = settings.getValue("notes") as JsonObject
        val notes = (own.getValue("notes") as JsonArray).mapIndexed { i, n ->
            if (i == 0) JsonObject((n as JsonObject) + ("text" to str(text))) else n
        }
        val next = JsonObject(settings + ("notes" to JsonObject(own + ("notes" to JsonArray(notes)))))
        world.writeJson(key, JsonObject(all + ("state" to JsonObject(state + ("widgetSettings" to next)))))
    }

    override suspend fun check(world: RealWorld) {
        val repo = world.phone.notes("notes")
        var base = repo.save("1", "start", null).base
        repo.save("2", "second", null)
        world.sync()
        assertEquals(listOf("start", "second"), texts(world))

        // The computer changes the note, the phone has it, and the editor still holds a draft.
        typeOnComputer(world, "from the computer")
        world.sync()
        val result = repo.save("1", "from the phone", base)
        assertTrue("$result", result is SaveResult.CopyMade)
        world.sync()
        val both = listOf("from the phone", "second", "from the computer")
        assertEquals(both, repo.now().map { it.text })
        assertEquals(both, texts(world))
        assertEquals((result as SaveResult.CopyMade).id, content(stored(world)[2]["id"]))

        // The same, but the phone saves before it has the computer's text.
        base = result.base
        typeOnComputer(world, "computer again")
        val unseen = repo.save("1", "phone again", base)
        assertTrue("$unseen", unseen is SaveResult.Saved)
        world.sync()
        val kept = repo.now().map { it.text }
        assertEquals(kept, texts(world))
        assertTrue("$kept", kept.containsAll(listOf("phone again", "computer again")))
    }
}
