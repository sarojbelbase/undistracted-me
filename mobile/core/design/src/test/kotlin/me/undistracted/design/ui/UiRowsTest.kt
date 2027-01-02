package me.undistracted.design.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.UmIcons
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UiRowsTest {
    @get:Rule val compose = createComposeRule()

    private val hour = 3_600_000L
    private val now = 100 * hour

    @Composable
    private fun Rows(go: () -> Unit = {}) {
        UmSection("Clock", action = { UmButton("Reset", {}, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm) }) {
            UmRow("Show seconds", description = "Next to the time") { UmToggle(true, {}, "Show seconds") }
            UmDivider()
            UmRow("Accounts & data", icon = UmIcons.PeopleFill, onClick = {})
            UmDivider()
            UmRow("Accent color", description = "The color of what is picked") {
                UmLocked(true, "Accent color", "Retro has its own colors.", go = UmGo("Go to Appearance", go)) {
                    UmButton("Cocoa", {})
                }
            }
        }
        UmNotice("A backup does not hold notes.")
        UmNotice("Google Drive is full", tone = UmTone.Warn) { UmButton("Open", {}, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm) }
        UmNotice("Could not sync. It will try again soon.", tone = UmTone.Danger)
    }

    private val states = listOf<Pair<String, UmLoad<List<String>>?>>(
        "loading" to null,
        "empty" to UmLoad(emptyList()),
        "offline saved" to UmLoad(listOf("Rent"), now - 2 * hour, UmProblem.Offline),
        "offline" to UmLoad(null, null, UmProblem.Offline),
        "failed saved" to UmLoad(listOf("Rent"), now - hour, UmProblem.Failed),
        "failed" to UmLoad(null, null, UmProblem.Failed),
        "signed out" to UmLoad(null, null, UmProblem.SignedOut),
        "no scope" to UmLoad(null, null, UmProblem.NoScope),
        "full" to UmLoad(listOf("Rent"), now, UmProblem.Full),
        "newer" to UmLoad(listOf("Rent"), now, UmProblem.Newer),
    )

    @Composable
    private fun State(load: UmLoad<List<String>>?) {
        UmLoadable(
            load,
            empty = { UmEmpty("No expenses yet", text = "Use + to add one.", icon = UmIcons.WalletFill) },
            onRetry = {},
            onSignIn = {},
            now = now,
        ) { rows -> rows.forEach { UmRow(it) } }
    }

    private fun tops(width: Int, fontScale: Float): List<Float> {
        val choices = listOf("system", "24h", "12h").zip(listOf("Follow Settings", "24-hour", "12-hour"))
            .map { UmOption(it.first, it.second) }
        compose.setContent {
            val density = LocalDensity.current.density
            CompositionLocalProvider(LocalDensity provides Density(density, fontScale)) {
                Themed { Box(Modifier.width(width.dp)) { UmSegmented(choices, "system", {}, "Time format") } }
            }
        }
        return choices.map { compose.onNodeWithText(it.label).fetchSemanticsNode().boundsInRoot.top }
    }

    @Test
    fun segmentsStandSideBySide() = assertEquals(1, tops(320, 1f).distinct().size)

    @Test
    fun segmentsGoUnderEachOtherBeforeAWordBreaks() = assertEquals(3, tops(288, 2f).distinct().size)

    @Test
    fun controlsAreBigAndNamed() {
        compose.setContent { Themed { Rows() } }
        compose.assertControls(atLeast = 4)
    }

    @Test
    fun aLockedControlSaysWhyAndLeadsThere() {
        var went = 0
        var pressed = 0
        compose.setContent {
            Themed {
                UmLocked(true, "Accent color", "Retro has its own colors.", go = UmGo("Go to Appearance") { went++ }) {
                    UmButton("Cocoa", { pressed++ })
                }
            }
        }
        compose.onNodeWithContentDescription("Accent color: locked. Retro has its own colors.").performClick()
        compose.onNodeWithText("Retro has its own colors.").assertExists()
        compose.onNodeWithText("Go to Appearance").performClick()
        assertEquals(1, went)
        assertEquals(0, pressed)
    }

    @Test
    fun everyStateHasItsWords() {
        val load = mutableStateOf<UmLoad<List<String>>?>(null)
        compose.setContent { Themed { State(load.value) } }
        compose.onNodeWithContentDescription("Loading").assertExists()
        val words = mapOf(
            "empty" to "No expenses yet",
            "offline" to "No internet",
            "failed saved" to "Try again",
            "failed" to "Could not open this",
            "signed out" to "Google signed you out. Sign in to sync again.",
            "no scope" to "Google Drive is not allowed. Sign in again and allow it.",
            "full" to "Google Drive is full",
            "newer" to "Update the app to sync",
        )
        for ((name, value) in states) {
            val said = words[name] ?: continue
            compose.runOnIdle { load.value = value }
            compose.onNodeWithText(said).assertExists()
        }
        compose.runOnIdle { load.value = states.first { it.first == "offline saved" }.second }
        compose.onNodeWithText("Rent").assertExists()
        compose.onNodeWithContentDescription("No internet. Last updated 2h ago").assertExists()
    }

    @Test
    fun sheet() = uiSheet("ui-rows") { Rows() }

    @Test
    fun stateSheet() = me.undistracted.design.Shots.sheet(
        "ui-states",
        states.flatMap { (name, load) ->
            listOf(false, true).map { dark ->
                "$name ${if (dark) "dark" else "light"}" to @Composable { Themed("paper", dark) { State(load) } }
            }
        },
    )
}
