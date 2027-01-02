package me.undistracted.design.ui

import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.shadowBitmap
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertSame
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UiMovedTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aToggleMovesBeforeTheStoreAnswersAndGoesBackWhenItNeverDoes() {
        compose.setContent { Themed { UmToggle(false, {}, "Repeat") } }
        compose.mainClock.autoAdvance = false
        compose.onNodeWithContentDescription("Repeat").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithContentDescription("Repeat").assertIsOn()
        compose.mainClock.advanceTimeBy(4_000)
        compose.onNodeWithContentDescription("Repeat").assertIsOff()
    }

    @Test
    fun aChoiceMovesAtOnce() {
        compose.setContent { Themed { UmSegmented(listOf(UmOption(1, "One"), UmOption(2, "Two")), 1, {}, "Count") } }
        compose.mainClock.autoAdvance = false
        compose.onNodeWithText("Two").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithText("Two").assertIsSelected()
    }

    @Test
    fun aShadowIsBlurredOnceForEachShapeAndBlur() {
        val size = Size(200f, 100f)
        fun made(sigma: Float) = shadowBitmap(Outline.Rectangle(Rect(0f, 0f, 200f, 100f)), size, sigma, 0.25f)
        assertSame(made(8f), made(8f))
        assertNotSame(made(8f), made(12f))
    }
}
