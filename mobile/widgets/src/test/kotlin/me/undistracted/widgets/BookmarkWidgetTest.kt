package me.undistracted.widgets

import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.widgets.bookmark.BookmarkWidget
import me.undistracted.widgets.core.WidgetKey
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class BookmarkWidgetTest : SettingsTest() {
    private val zone = ZoneId.of("UTC")

    private fun key(type: String) = WidgetKey(type, "home", type, JsonObject(emptyMap()))

    private fun set(field: String, value: String) = runBlocking { ws.settings.setWidget("bookmark", field, JsonPrimitive(value)) }

    private fun one() = runBlocking { BookmarkWidget.data(ws, key("bookmark"), 0, zone) }

    @Test
    fun pictures() = WidgetShots.sheet(BookmarkWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(BookmarkWidget)

    @Test
    fun aBookmarkWithoutANameIsNamedByItsAddress() {
        assertNull(one().site)
        set("url", "https://app.example.com/page")
        assertEquals("Example", one().site!!.name)
        assertEquals("https://app.example.com/page", one().site!!.url)
        set("name", "Work")
        assertEquals("W", one().site!!.letter)
    }

    @Test
    fun onlyWebAddressesAreOpenedAndLongOnesStayWhole() {
        set("url", "javascript:alert(1)")
        assertEquals("", one().site!!.url)
        val long = "https://example.com/" + "a".repeat(1_500)
        set("url", long)
        assertEquals(long, one().site!!.url)
        assertEquals(long, me.undistracted.widgets.core.prepared(BookmarkWidget, one()).first.site!!.url)
    }

    @Test
    fun savingInTheSettingsAlsoKeepsABookmark() {
        page("bookmark")
        ready(androidx.compose.ui.test.hasContentDescription("Link"))
        compose.onNodeWithContentDescription("Link").performTextInput("github.com")
        compose.waitForIdle()
        compose.onNodeWithText("Add bookmark").performClick()
        val written = written("ws/", 2)
        assertEquals("\"https://github.com/\"", written["ws/bookmark/url"])
        assertEquals("\"Github\"", written["ws/bookmark/name"])
        settle { runBlocking { ws.bookmarks.now().size == 1 } }
        assertEquals("Github", runBlocking { ws.bookmarks.all.first().single().title })
    }
}
