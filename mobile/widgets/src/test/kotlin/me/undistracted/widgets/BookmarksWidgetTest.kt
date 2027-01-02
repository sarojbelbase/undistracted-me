package me.undistracted.widgets

import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.quickaccess.QuickAccessWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class BookmarksWidgetTest : SettingsTest() {
    private fun grid() = runBlocking {
        QuickAccessWidget.data(ws, WidgetKey("quickAccess", "home", "quickAccess", JsonObject(emptyMap())), 0, ZoneId.of("UTC"))
    }

    @Test
    fun pictures() = WidgetShots.sheet(QuickAccessWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(QuickAccessWidget)

    @Test
    fun theGridIsTheSharedBookmarksNewestFirstAndTwentyAtMost() {
        runBlocking {
            for (i in 1..21) {
                now++
                ws.bookmarks.add("https://example.com/$i", "", "letter", i.toLong())
            }
        }
        val data = grid()
        assertEquals(20, data.total)
        assertEquals("https://example.com/21", data.sites.first().url)
        assertTrue(data.sites.none { it.url == "https://example.com/1" })
        // The same address is not added again.
        runBlocking { ws.bookmarks.add("https://example.com/5", "Other", "letter", 99) }
        assertEquals("https://example.com/21", grid().sites.first().url)
        assertEquals("Example", grid().sites.single { it.url == "https://example.com/5" }.name)
    }
}
