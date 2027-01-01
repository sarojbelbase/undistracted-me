package me.undistracted.app

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import me.undistracted.app.settings.appearance.AppearanceAct
import me.undistracted.app.settings.appearance.AppearanceRoute
import me.undistracted.app.settings.appearance.AppearanceScreen
import me.undistracted.app.settings.appearance.AppearanceState
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.design.umCard
import me.undistracted.model.shared.Shared
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Stands for the widget preview in pictures: a card in the look, so that they do not depend on it. */
@Composable
private fun Face(look: Look, modifier: Modifier) {
    UmTheme(look, look.mode == "dark") {
        Column(modifier.umCard("face").padding(12.dp), Arrangement.spacedBy(6.dp)) {
            BasicText("Rs. 2,450", style = UmTheme.type.heading)
            BasicText("This week", style = UmTheme.type.caption)
        }
    }
}

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class AppearanceTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var state by mutableStateOf(AppearanceState(Look.of(null), own = false, dark = false))
    private val acts = mutableListOf<AppearanceAct>()

    private fun show() = compose.setContent {
        UmTheme(state.look, state.dark) {
            Page { AppearanceScreen(state, { acts += it }, {}) { look, modifier -> Face(look, modifier) } }
        }
    }

    private fun tap(name: String) =
        compose.onNode(hasContentDescription(name, substring = true)).performScrollTo().performClick()

    private fun picture(name: String) = compose.onRoot().captureRoboImage(
        "src/test/pictures/$name.png",
        RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
    )

    @Test
    fun eachStyleThemeAndAccentCanBePicked() {
        show()
        for (style in listOf("Glass", "Retro", "Solid")) tap("$style. ")
        compose.onNodeWithText("Dark").performScrollTo().performClick()
        for (accent in Shared.accents) compose.onNodeWithContentDescription(accent.name).assertExists()
        tap("Blueberry")
        assertEquals(13, Shared.accents.size)
        assertEquals(
            listOf(
                "cardStyle" to "glass", "cardStyle" to "retro", "cardStyle" to "solid",
                "mode" to "dark", "accent" to "Blueberry",
            ).map { AppearanceAct.Pick(it.first, it.second) },
            acts,
        )
        compose.onNodeWithContentDescription("Paper. Warm paper with a soft grain").assertIsSelected()
    }

    @Test
    fun colorsAreForSolidOnly() {
        show()
        compose.onNodeWithText("Colors").assertDoesNotExist()
        state = state.copy(look = state.look.copy(cardStyle = "solid"))
        for (palette in Shared.palettes) compose.onNodeWithText(palette.name).assertExists()
        compose.onNodeWithText("Dracula").performScrollTo().performClick()
        assertEquals(listOf(AppearanceAct.Pick("palette", "dracula")), acts)
    }

    @Test
    fun theAccentIsLockedWhereTheStyleDecides() {
        show()
        for ((style, why) in listOf(
            "retro" to "Retro keeps the accent you used last. Switch style to change it.",
            "solid" to "Solid has its own accent. Yours is back in any other style.",
        )) {
            state = state.copy(look = state.look.copy(cardStyle = style))
            compose.onNodeWithText(why).assertExists()
            compose.onNodeWithContentDescription("Blueberry").assertDoesNotExist()
            compose.onNode(hasContentDescription("Accent color", substring = true) and hasContentDescription(why, substring = true))
                .assertExists()
        }
    }

    @Test
    fun theOwnLookBringsTheFollowSwitchAndLocksTheTheme() {
        show()
        compose.onNodeWithText("Follow the phone").assertDoesNotExist()
        compose.onNode(hasContentDescription("Use a different look on this phone") and isToggleable())
            .performScrollTo().performClick()
        state = state.copy(own = true)
        compose.onNode(hasContentDescription("Follow the phone") and isToggleable()).performScrollTo().performClick()
        assertEquals(listOf(AppearanceAct.Own(true), AppearanceAct.Pick("mode", PHONE_MODE)), acts)
        state = state.copy(look = state.look.copy(mode = PHONE_MODE), dark = true)
        compose.onNodeWithText("Your phone decides").assertExists()
        compose.onNodeWithText("Dark").assertDoesNotExist()
        compose.onNode(hasContentDescription("Follow the phone") and isToggleable()).performScrollTo().performClick()
        assertEquals(AppearanceAct.Pick("mode", "dark"), acts.last())
    }

    @Test
    fun theRouteWritesWhatIsPicked() {
        val graph = testContext().graph
        compose.setContent { UmTheme(Look.of(null), false) { AppearanceRoute {} } }
        compose.onNode(hasContentDescription("Retro. ", substring = true)).performScrollTo().performClick()
        compose.waitUntil(10_000) { graph.lookSource.look.value.cardStyle == "retro" }
        compose.onNode(hasText("Retro keeps the accent", substring = true)).assertExists()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-hdpi")
    fun appearance() {
        show()
        picture("appearance-411")
    }

    /** The page in every style, by day and by night, side by side. */
    @Test
    @Config(qualifiers = "w1520dp-h1480dp-mdpi")
    fun everyLook() {
        compose.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density * 0.6f, 1f)) {
                Column {
                    for (dark in listOf(false, true)) {
                        Row {
                            for (style in listOf("paper", "glass", "retro", "solid")) {
                                val look = Look(style, if (dark) "dark" else "light", "Cocoa", "nord")
                                UmTheme(look, dark) {
                                    Box(Modifier.size(380.dp, 740.dp)) {
                                        Page {
                                            AppearanceScreen(AppearanceState(look, false, dark), {}, {}) { l, m -> Face(l, m) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        picture("appearance-looks")
    }
}
