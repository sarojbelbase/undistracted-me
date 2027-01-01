package me.undistracted.widgets

import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private const val SEARCH = "Search a city or country"

// The test source is in Kathmandu.
class ClockSettingsTest : SettingsTest() {

    private fun chosen(vararg zones: String) = runBlocking {
        ws.settings.setWidget("clock", "timezones", JsonArray(zones.map(::JsonPrimitive)))
    }

    @Test
    fun aQuickPickIsWrittenAsTheExtensionDoes() {
        page("clock")
        compose.onNodeWithText("Tokyo").performClick()
        assertEquals(mapOf("ws/clock/timezones" to "[\"Asia/Tokyo\"]"), written("ws/"))
        ready(hasContentDescription("Remove Tokyo"))
        compose.onNodeWithContentDescription("Remove Tokyo").performClick()
        settle { stored("ws/")["ws/clock/timezones"] == "[]" }
    }

    @Test
    fun theDifferenceIsFromTheGivenZone() {
        chosen("Asia/Tokyo", "Europe/London")
        page("clock")
        // Kathmandu is 5h 45m ahead of London in winter and 3h 15m behind Tokyo.
        ready(hasText("3h 15m ahead", substring = true))
        ready(hasText("5h 45m behind", substring = true))
        compose.onNodeWithContentDescription(SEARCH).performTextInput("kathmandu")
        ready(hasText("Same time", substring = true))
    }

    @Test
    fun aThirdCityIsRefused() {
        chosen("Asia/Tokyo", "Europe/London")
        page("clock")
        compose.onNodeWithText("Two cities at most").assertDoesNotExist()
        compose.onNodeWithText("Dubai").performClick()
        ready(hasText("Two cities at most"))
        quiet()
        assertEquals("[\"Asia/Tokyo\",\"Europe/London\"]", stored("ws/")["ws/clock/timezones"])
    }

    @Test
    fun searchFindsByCityAndSaysWhenNothingIsFound() {
        page("clock")
        compose.onNodeWithContentDescription(SEARCH).performTextInput("zzzz")
        ready(hasText("No city or country by that name"))
        assertTrue(compose.onAllNodesWithText("Tokyo").fetchSemanticsNodes().isEmpty())
    }
}
