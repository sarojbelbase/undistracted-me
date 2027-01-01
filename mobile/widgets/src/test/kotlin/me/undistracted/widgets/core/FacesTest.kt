package me.undistracted.widgets.core

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import me.undistracted.design.Shots
import me.undistracted.design.UmTheme
import androidx.glance.LocalContext
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.WidgetShots
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class FacesTest {
    private val theme = WidgetTheme(Look("paper", "light", "Cocoa", "nord"), "tasks")
    private val dark = WidgetTheme(Look("retro", "dark", "Cocoa", "nord"), "tasks")

    private val states: Map<String, @Composable (FaceBox, WidgetTheme) -> Unit> = mapOf(
        "gone" to { box, t -> States.Gone(box, t, null) },
        "setup" to { box, t -> States.NeedsSetup(box, t, null) },
        "offline" to { box, t -> States.Offline(box, t, null) },
        "signed-out" to { box, t -> States.SignedOut(box, t, null) },
        "empty" to { box, t -> States.Empty(box, t, UmIcons.WalletFill, "No expenses yet", "Log a spend to start.", "Add", null) },
    )

    private fun face(state: @Composable (FaceBox, WidgetTheme) -> Unit, theme: WidgetTheme):
        @Composable (androidx.compose.ui.unit.Dp, androidx.compose.ui.unit.Dp) -> Unit = { w, h ->
        state(FaceBox(w, h, LocalContext.current.resources.configuration.fontScale), theme)
    }

    @Test
    fun statePictures() {
        for ((name, state) in states) WidgetShots.sheet("core-state-$name", face(state, theme))
        WidgetShots.sheet("core-state-gone-retro-dark", face(states.getValue("gone"), dark))
        WidgetShots.withFontScale(2f) { WidgetShots.sheet("core-state-gone-font20", face(states.getValue("gone"), theme)) }
    }

    @Test
    fun statesAreTidyAtEverySizeAndScale() {
        for (scale in listOf(1f, 1.3f, 2f)) {
            WidgetShots.withFontScale(scale) {
                for (state in states.values) WidgetShots.assertTidy(face(state, theme))
            }
        }
    }

    @Test
    fun specPictures() = WidgetShots.sheet(ListSpec, "core-list")

    @Test
    fun specIsTidy() = WidgetShots.assertTidy(ListSpec)

    // The update stays under 500 KB, which assertTidy checks, whatever the spec gives.
    @Test
    fun aHugeSampleIsSmallEnoughToSend() = WidgetShots.assertTidy { w, h -> WidgetShots.Sample(ListSpec, huge, w, h) }

    @Test
    fun setupScreenPictures() = Shots.sheet(
        "core-setup-screen",
        listOf("light" to false, "dark" to true).map { (name, isDark) ->
            name to @Composable {
                Box(Modifier.size(320.dp, 420.dp)) {
                    UmTheme(me.undistracted.design.Look("paper", name, "Cocoa", "nord"), isDark) {
                        Setup(
                            "Tasks",
                            listOf(Choice("tasks", "Tasks 1", "7 tasks"), Choice("tasks_1_abcd", "Tasks 2", null)),
                            pick = {},
                            new = {},
                        )
                    }
                }
            }
        },
        look = true,
    )
}
