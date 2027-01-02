package me.undistracted.model.bookmark

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.testing.Fixtures
import org.junit.Test

class BookmarkFixtureTest {
    private fun str(c: Fixtures.Case) = c.args[0].jsonPrimitive.content

    @Test
    fun linkFrom() = Fixtures.run("bookmark", "linkFrom") { c -> JsonPrimitive(linkFrom(str(c))) }

    @Test
    fun getHostname() = Fixtures.run("bookmark", "getHostname") { c -> JsonPrimitive(getHostname(str(c))) }

    @Test
    fun shorthandFromUrl() = Fixtures.run("bookmark", "shorthandFromUrl") { c -> JsonPrimitive(shorthandFromUrl(str(c))) }
}
