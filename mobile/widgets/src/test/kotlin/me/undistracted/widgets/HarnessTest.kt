package me.undistracted.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import me.undistracted.design.Shots
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import android.content.Context
import androidx.glance.GlanceId

/** The picture harness itself, tried on a throwaway face. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
class HarnessTest {

    class Tap : ActionCallback {
        override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) = Unit
    }

    @Test
    fun sampleFaceIsTidy() = WidgetShots.assertTidy { w, h -> Sample(w, h) }

    @Test
    fun sampleFaceSheet() = WidgetShots.sheet("harness-widget") { w, h -> Sample(w, h) }

    @Test
    fun composeSheet() = Shots.sheet(
        "harness-compose",
        listOf(
            "text" to { androidx.compose.material3.Text("Harness") },
            "button" to { androidx.compose.material3.Button(onClick = {}) { androidx.compose.material3.Text("Add") } },
        ),
        look = true,
    )

    @Test
    fun cutTextFails() = fails("text") {
        Box(GlanceModifier.fillMaxSize()) {
            Text(
                "This line is far too long for one small widget and has to be cut somewhere. ".repeat(4),
                maxLines = 1,
            )
        }
    }

    @Test
    fun childOutsideFails() = fails("child outside its parent") {
        Box(GlanceModifier.fillMaxSize()) {
            Box(GlanceModifier.size(600.dp)) {}
        }
    }

    @Test
    fun namelessButtonFails() = fails("without a description or text") {
        Box(GlanceModifier.fillMaxSize()) {
            Box(GlanceModifier.size(48.dp).background(Color.Gray).clickable(actionRunCallback<Tap>())) {}
        }
    }

    private fun fails(words: String, face: @Composable () -> Unit) {
        val error = assertThrows(AssertionError::class.java) { WidgetShots.assertTidy { _, _ -> face() } }
        assertTrue(error.message, error.message!!.contains(words))
    }

    // Says its size, and shows more as it grows.
    @Composable
    private fun Sample(w: Dp, h: Dp) {
        val ink = ColorProvider(Color.Black)
        Column(
            GlanceModifier.fillMaxSize().background(Color.White).cornerRadius(16.dp).padding(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text("${w.value.toInt()}", style = TextStyle(color = ink, fontSize = 13.sp), maxLines = 1)
            if (h >= 110.dp) {
                Text("खर्च १,२५० रु", style = TextStyle(color = ink, fontSize = 13.sp))
                Box(
                    GlanceModifier.size(48.dp).background(Color.LightGray).clickable(actionRunCallback<Tap>())
                        .semantics { contentDescription = "Add" },
                    contentAlignment = Alignment.Center,
                ) { Text("+", style = TextStyle(color = ink, fontSize = 20.sp)) }
            }
        }
    }
}
