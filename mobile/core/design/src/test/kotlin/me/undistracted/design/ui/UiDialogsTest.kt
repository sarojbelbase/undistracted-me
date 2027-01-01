package me.undistracted.design.ui

import android.os.Looper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureScreenRoboImage
import me.undistracted.design.UmIcons
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowDialog

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w360dp-h740dp-xhdpi")
class UiDialogsTest {
    @get:Rule val compose = createComposeRule()

    private var closed = 0

    @Composable
    private fun Dialog(dirty: Boolean = false, steps: Int = 2, submit: String? = "Add expense") {
        val all = listOf(
            UmStep("Amount", hint = "How much and what for") {
                UmAmountField("1250", {}, "Amount", currency = "$")
                UmField("Lunch", {}, "Name")
            },
            UmStep("Details") { UmRow("Repeat") { UmToggle(false, {}, "Repeat") } },
        )
        UmStepDialog(
            "New expense",
            all.take(steps),
            onClose = { closed++ },
            icon = UmIcons.WalletFill,
            submit = submit,
            dirty = dirty,
        )
    }

    private fun back() {
        compose.waitForIdle()
        compose.runOnUiThread { @Suppress("DEPRECATION") ShadowDialog.getLatestDialog().onBackPressed() }
        shadowOf(Looper.getMainLooper()).idle()
        compose.waitForIdle()
    }

    @Test
    fun backWithTypedTextAsksFirst() {
        compose.setContent { Themed { Dialog(dirty = true) } }
        back()
        compose.onNodeWithText("Discard your changes?").assertExists()
        assertEquals(0, closed)
        // Back again means keep.
        back()
        compose.onNodeWithText("Discard your changes?").assertDoesNotExist()
        assertEquals(0, closed)
        back()
        compose.onNodeWithText("Discard").performClick()
        assertEquals(1, closed)
    }

    @Test
    fun backWithoutTextCloses() {
        compose.setContent { Themed { Dialog() } }
        back()
        assertEquals(1, closed)
    }

    @Test
    fun stepsGoForwardAndBack() {
        compose.setContent { Themed { Dialog() } }
        compose.onNodeWithText("How much and what for").assertExists()
        compose.onNodeWithText("Next: Details").performClick()
        compose.onNodeWithText("Add expense").assertExists()
        compose.onNodeWithText("Back").performClick()
        compose.onNodeWithContentDescription("Step 2 of 2: Details").performClick()
        compose.onNodeWithText("Repeat").assertExists()
    }

    @Test
    fun controlsAreBigAndNamed() {
        compose.setContent { Themed { Dialog() } }
        compose.assertControls(atLeast = 7)
    }

    @OptIn(ExperimentalRoborazziApi::class)
    private fun picture(name: String, style: String, dark: Boolean, dirty: Boolean = false) {
        compose.setContent { Themed(style, dark) { Dialog(dirty = dirty) } }
        if (dirty) back()
        compose.waitForIdle()
        captureScreenRoboImage(
            "src/test/pictures/ui-dialog-$name.png",
            RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
        )
    }

    @Test fun paperLight() = picture("paper-light", "paper", false)
    @Test fun paperDark() = picture("paper-dark", "paper", true)
    @Test fun glassLight() = picture("glass-light", "glass", false)
    @Test fun retroDark() = picture("retro-dark", "retro", true)
    @Test fun solidLight() = picture("solid-light", "solid", false)
    @Test fun discard() = picture("discard", "paper", false, dirty = true)
}
