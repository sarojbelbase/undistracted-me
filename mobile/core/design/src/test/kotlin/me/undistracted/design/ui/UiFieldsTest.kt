package me.undistracted.design.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.UmIcons
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.LocalDate
import java.time.LocalTime

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UiFieldsTest {
    @get:Rule val compose = createComposeRule()

    private val today = LocalDate.of(2027, 1, 1)
    private val whenever = UmDateTime(LocalDate.of(2027, 1, 15), LocalTime.of(17, 30))

    @Composable
    private fun Fields() {
        var name by remember { mutableStateOf("Lunch") }
        var amount by remember { mutableStateOf("1250") }
        var category by remember { mutableStateOf("food") }
        UmField(name, { name = it }, "Name")
        UmAmountField(amount, { amount = it }, "Amount", currency = "रु")
        UmField("", {}, "Note", placeholder = "What was it for?", error = "Write a few words")
        UmSelect(listOf(UmOption("food", "Food"), UmOption("home", "Home")), category, { category = it }, "Category", icon = UmIcons.GridFill)
        UmSearchField("rent", {})
        UmSegmentedDateTime(whenever, {}, "When", today, clock24 = false)
        UmSegmentedDateTime(whenever, {}, "Day", today, mode = UmDateMode.Date, dateFormat = "bikramSambat")
        UmSegmentedDateTime(UmDateTime(), {}, "Time", today, mode = UmDateMode.Time)
    }

    @Test
    fun controlsAreBigAndNamed() {
        compose.setContent { Themed { Fields() } }
        compose.assertControls(atLeast = 16)
    }

    @Test
    fun theAmountIsTheRawText() {
        var raw = ""
        compose.setContent {
            Themed { UmAmountField(raw, { raw = it }, "Amount") }
        }
        compose.onNodeWithContentDescription("Amount").performTextInput("१२,50")
        assertEquals("१२,50", raw)
    }

    @Test
    fun aPickFromTheMenu() {
        var category = "food"
        compose.setContent {
            Themed { UmSelect(listOf(UmOption("food", "Food"), UmOption("home", "Home")), category, { category = it }, "Category") }
        }
        compose.onNodeWithContentDescription("Category").performClick()
        compose.onNodeWithText("Home").performClick()
        assertEquals("home", category)
        // The menu is closed and only the field says the pick, before anyone gives it back.
        compose.onAllNodesWithText("Home").assertCountEquals(1)
    }

    @Test
    fun digitsMoveOnToTheNextPart() {
        var value by mutableStateOf(UmDateTime())
        compose.setContent { Themed { UmSegmentedDateTime(value, { value = it }, "When", today) } }
        compose.onNodeWithContentDescription("When, Month").performClick()
        compose.onNodeWithContentDescription("When, Month").performTextInput("3")
        compose.onNodeWithContentDescription("When, Day").performTextInput("25")
        compose.onNodeWithContentDescription("When, Year").performTextInput("2028")
        compose.onNodeWithContentDescription("When, Hour").performTextInput("9")
        compose.onNodeWithContentDescription("When, Minute").performTextInput("05")
        compose.runOnIdle { assertEquals(UmDateTime(LocalDate.of(2028, 3, 25), LocalTime.of(9, 5)), value) }
    }

    @Test
    fun aBikramSambatDayIsStoredAsItsAdDay() {
        var value by mutableStateOf(UmDateTime(today))
        compose.setContent {
            Themed { UmSegmentedDateTime(value, { value = it }, "Day", today, mode = UmDateMode.Date, dateFormat = "bikramSambat") }
        }
        // 2027-01-01 is 17 Poush 2083.
        compose.onNodeWithContentDescription("Day, Day").performClick()
        compose.onNodeWithContentDescription("Day, Day").performTextInput("18")
        compose.runOnIdle { assertEquals(LocalDate.of(2027, 1, 2), value.date) }
    }

    @Test
    fun aDayPastTheEndOfTheMonthIsItsLastDay() {
        var value by mutableStateOf(UmDateTime(LocalDate.of(2027, 2, 1)))
        compose.setContent { Themed { UmSegmentedDateTime(value, { value = it }, "Day", today, mode = UmDateMode.Date) } }
        compose.onNodeWithContentDescription("Day, Day").performClick()
        compose.onNodeWithContentDescription("Day, Day").performTextInput("31")
        compose.runOnIdle { assertEquals(LocalDate.of(2027, 2, 28), value.date) }
    }

    @Test
    fun sheet() = uiSheet("ui-fields") { Fields() }
}
