package me.undistracted.widgets

import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.occasions.occasions
import me.undistracted.model.occasions.Occasion
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.occasions.DaysData
import me.undistracted.widgets.occasions.OccasionsWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.annotation.Config

@Config(qualifiers = "w411dp-h4000dp-xhdpi")
class OccasionsWidgetTest : SettingsTest() {
    private val key = WidgetKey("occasions", "home", "occasions", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    private val at = LocalDate.parse("2027-01-01").atTime(12, 0).atZone(zone).toInstant().toEpochMilli()

    private fun day(id: String, name: String, month: Int, day: Int, type: String = "birthday") =
        Occasion(id, name, type, month, day, "manual", JsonObject(emptyMap()))

    private fun save(vararg days: Occasion) = runBlocking { days.forEach { ws.occasions.save(it) } }

    private fun data(): DaysData = runBlocking { OccasionsWidget.data(ws, key, at, zone) }

    @Test
    fun pictures() = WidgetShots.sheet(OccasionsWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(OccasionsWidget)

    @Test
    fun soonestFirstWithTodayAndTomorrowAsWords() {
        save(day("manual_1", "Sam", 12, 31), day("manual_2", "Asha", 1, 1), day("manual_3", "Grandparents", 1, 2, "anniversary"))
        val data = data()
        assertEquals(listOf("Asha", "Grandparents", "Sam"), data.rows.map { it.name })
        assertEquals(listOf("Today", "Tomorrow"), data.rows.take(2).map { it.due })
        assertEquals("Birthday · Jan 1", data.rows[0].what)
        assertEquals(3, data.count)
        assertTrue(data.rows.all { it.own })
        assertEquals(
            LocalDate.parse("2027-01-02").atStartOfDay(zone).toInstant().toEpochMilli(),
            runBlocking { OccasionsWidget.nextChange(ws, key, at, zone) },
        )
    }

    @Test
    fun theSettingsListTheOwnOnesWithRemoveAndUndo() {
        save(day("manual_1", "Asha", 3, 4))
        page("occasions")
        ready(hasText("Added by you"))
        compose.onNodeWithText("Google Contacts").assertExists()
        ready(hasText("Mar 4"))
        compose.onNodeWithContentDescription("Remove Asha's birthday").performClick()
        ready(hasText("Removed Asha's birthday"))
        assertTrue(runBlocking { ws.occasions.now() }.isEmpty())
        compose.onNodeWithText("Undo").performClick()
        settle { runBlocking { ws.occasions.now() }.size == 1 }
    }
}
