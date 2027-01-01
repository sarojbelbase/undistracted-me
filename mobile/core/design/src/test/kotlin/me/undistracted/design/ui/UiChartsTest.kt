package me.undistracted.design.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UiChartsTest {
    @get:Rule val compose = createComposeRule()

    private val week = listOf("Mon" to 10, "Tue" to 40, "Wed" to 25, "Thu" to 0, "Fri" to 55, "Sat" to 30)
        .map { (day, n) -> UmPoint(day, n.toFloat(), "$n") }

    @Composable
    private fun Charts() {
        UmProgress(0.6f, "Budget used")
        UmProgress(0f, "Nothing used")
        UmSparkline(week, "Spending")
        UmBars(week, "This week")
        UmUndoBar("Expense removed", {}, {})
    }

    @Test
    fun aChartIsOneSentence() {
        compose.setContent { Themed { Charts() } }
        compose.onNodeWithContentDescription("Spending: Mon 10, Tue 40, Wed 25, Thu 0, Fri 55, Sat 30.").assertExists()
        compose.onNodeWithContentDescription("This week: Mon 10, Tue 40, Wed 25, Thu 0, Fri 55, Sat 30.").assertExists()
        compose.onNodeWithContentDescription("Budget used").assertExists()
        compose.assertControls()
    }

    @Test
    fun undoFiresWithinSixSeconds() {
        var undone = 0
        var gone = 0
        compose.mainClock.autoAdvance = false
        compose.setContent { Themed { UmUndoBar("Expense removed", { undone++ }, { gone++ }) } }
        compose.mainClock.advanceTimeBy(5_500)
        compose.onNodeWithText("Undo").performClick()
        compose.mainClock.advanceTimeBy(2_000)
        assertEquals(1, undone)
    }

    @Test
    fun undoIsGoneAfterSixSeconds() {
        var gone by mutableStateOf(0)
        compose.mainClock.autoAdvance = false
        compose.setContent { Themed { UmUndoBar("Expense removed", {}, { gone++ }) } }
        compose.mainClock.advanceTimeBy(6_100)
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithText("Undo").assertDoesNotExist()
        assertEquals(1, gone)
    }

    @Test
    fun sheet() = uiSheet("ui-charts") { Charts() }
}
