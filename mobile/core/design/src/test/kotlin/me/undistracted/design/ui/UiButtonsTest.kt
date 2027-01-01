package me.undistracted.design.ui

import android.provider.Settings
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.UmIcons
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UiButtonsTest {
    @get:Rule val compose = createComposeRule()

    private val sizes = listOf(UmOption("1x1", "Small"), UmOption("2x2", "Medium"), UmOption("3x3", "Large"))

    @Composable
    private fun Buttons() {
        var picked by remember { mutableStateOf("2x2") }
        var on by remember { mutableStateOf(true) }
        var done by remember { mutableStateOf(false) }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            UmButton("Save", {}, kind = UmButtonKind.Primary)
            UmButton("Pick a city", {}, kind = UmButtonKind.Soft)
            UmButton("Export", {}, icon = UmIcons.BoxArrowUpRight)
            UmButton("Back", {}, kind = UmButtonKind.Ghost)
            UmButton("Delete", {}, kind = UmButtonKind.Danger, size = UmButtonSize.Sm)
            UmButton("Off", {}, kind = UmButtonKind.Primary, enabled = false)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            UmIconButton(UmIcons.PlusLg, "Add", {}, accent = true)
            UmIconButton(UmIcons.Pencil, "Edit", {})
            UmIconButton(UmIcons.Trash3Fill, "Remove", {}, danger = true)
            UmToggle(on, { on = it }, "Show seconds")
            UmToggle(!on, {}, "Show date")
            UmCheck(done, { done = it }, "Buy milk")
            UmCheck(true, {}, "Pay rent")
        }
        UmSegmented(sizes, picked, { picked = it }, "Size")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            UmChip("Food", icon = UmIcons.CupFill, onClick = {})
            UmChip("Travel", selected = true, onClick = {})
            UmChip("Home", onRemove = {})
        }
    }

    @Test
    fun controlsAreBigAndNamed() {
        compose.setContent { Themed { Buttons() } }
        compose.assertControls(atLeast = 16)
        // Nothing here can be selected as text.
        compose.onAllNodes(SemanticsMatcher("selectable text") { SemanticsActions.SetSelection in it.config }).assertCountEquals(0)
    }

    @Test
    fun switchesChecksAndSegmentsChange() {
        compose.setContent { Themed { Buttons() } }
        compose.onNodeWithContentDescription("Show seconds").assertIsOn().performClick().assertIsOff()
        compose.onNodeWithContentDescription("Buy milk").assertIsOff().performClick().assertIsOn()
        compose.onNodeWithText("Large").performClick().assertIsSelected()
    }

    @Test
    fun removedAnimationsTakeNoTime() {
        var duration = -1
        Settings.Global.putFloat(testContext().contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
        compose.setContent { duration = umDuration(220) }
        compose.runOnIdle { assertEquals(0, duration) }
    }

    @Test
    fun sheet() = uiSheet("ui-buttons") { Buttons() }
}
