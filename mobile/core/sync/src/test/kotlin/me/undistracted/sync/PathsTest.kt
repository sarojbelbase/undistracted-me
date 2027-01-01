package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Assert.assertEquals
import org.junit.Test

class PathsTest {
    @Test
    fun shardsAndContentLikeJs() = Fixtures.run("edits", "paths") { c ->
        JsonArray(
            c.args[0].jsonArray.map {
                val path = it.jsonPrimitive.content
                JsonArray(listOf(JsonPrimitive(Paths.shardOf(path)), JsonPrimitive(Paths.isContent(path))))
            },
        )
    }

    @Test
    fun listsTheShardsLikeJs() = Fixtures.run("edits", "shards") { JsonArray(Paths.SHARDS.map(::JsonPrimitive)) }

    @Test
    fun buildsPathsWithEncodedIds() {
        assertEquals("tk/a%20b%2F%C3%A9%F0%9F%98%80", Paths.of("tk", "a b/é😀"))
        assertEquals("ws/w%2F1/currency", Paths.of("ws", "w/1", "currency"))
        assertEquals("x/e/~", Paths.of("x", "e", "~"))
        assertEquals("a b/é", Paths.decode(Paths.encode("a b/é")))
    }
}
