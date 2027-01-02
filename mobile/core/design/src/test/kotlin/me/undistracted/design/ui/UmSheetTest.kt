package me.undistracted.design.ui

import android.provider.Settings
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.click
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.PenCache
import me.undistracted.design.Shots
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class UmSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private val sheet get() = compose.onNodeWithContentDescription("Money")

    private fun width() = sheet.fetchSemanticsNode().boundsInRoot.width

    @Test
    fun allOfASheetCanBePressed() {
        var taps = 0
        compose.setContent { Themed { UmSheet({ taps++ }, Modifier.width(300.dp).height(120.dp), "Money") {} } }
        sheet.performTouchInput { click(Offset(3f, 3f)) }
        sheet.performTouchInput { click(Offset(width - 3f, height - 3f)) }
        sheet.performTouchInput { click(center) }
        assertEquals(3, taps)
        compose.assertControls()
    }

    @Test
    fun holdOpensTheOptionsAndTalkBackHasThemByName() {
        var held = 0
        compose.setContent { Themed { UmSheet({}, name = "Money", onHold = { held++ }) { UmText("1", me.undistracted.design.UmTheme.type.figure) } } }
        sheet.performTouchInput { down(center) }
        compose.mainClock.advanceTimeBy(1_000)
        sheet.performTouchInput { up() }
        assertEquals(1, held)
        val action = sheet.fetchSemanticsNode().config[SemanticsActions.CustomActions].single()
        assertEquals("Options", action.label)
        compose.runOnUiThread { action.action() }
        assertEquals(2, held)
    }

    @Test
    fun aSheetSinksFromTheFirstTouch() {
        compose.setContent { Themed { UmSheet({}, Modifier.width(300.dp).height(120.dp), "Money") {} } }
        val still = width()
        compose.mainClock.autoAdvance = false
        sheet.performTouchInput { down(center) }
        compose.mainClock.advanceTimeBy(200)
        assertTrue(width() < still)
        sheet.performTouchInput { up() }
        compose.mainClock.advanceTimeBy(300)
        assertEquals(still, width(), 0.5f)
    }

    @Test
    fun withAnimationsOffNothingSinks() {
        Settings.Global.putFloat(testContext().contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
        compose.setContent { Themed { UmSheet({}, Modifier.width(300.dp).height(120.dp), "Money") {} } }
        val still = width()
        compose.mainClock.autoAdvance = false
        sheet.performTouchInput { down(center) }
        compose.mainClock.advanceTimeBy(200)
        assertEquals(still, width(), 0f)
    }

    @Test
    fun manySheetsOfOneSizeDrawFewPaths() {
        val before = PenCache.made
        compose.setContent {
            Themed {
                LazyColumn(Modifier.height(800.dp)) {
                    items(100) { UmSheet({}, Modifier.width(300.dp).height(8.dp), seed = "sheet $it", padding = androidx.compose.foundation.layout.PaddingValues()) {} }
                }
            }
        }
        compose.onRoot().captureToImage()
        assertTrue("${PenCache.made - before}", PenCache.made - before <= 3)
    }

    @Test
    fun thePlusHasItsNameAndARowOfAGroupIsPressed() {
        var taps = 0
        compose.setContent {
            Themed {
                UmSheetGroup { UmRow("Clock", onClick = { taps++ }) }
                UmPlus({ taps++ }, "Add a clock", count = 2)
            }
        }
        compose.onNodeWithText("Clock").performClick()
        compose.onNodeWithContentDescription("Add a clock").performClick()
        assertEquals(2, taps)
        compose.assertControls(2)
    }

    @Test
    fun picture() = Shots.views(
        "sheets",
        listOf("paper", "glass", "retro", "solid").flatMap { style ->
            listOf(false, true).map { dark ->
                "$style ${if (dark) "dark" else "light"}" to { context: android.content.Context ->
                    androidx.compose.ui.platform.ComposeView(context).apply {
                        setContent {
                            Themed(style, dark) {
                                val gap = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)
                                androidx.compose.foundation.layout.Row(horizontalArrangement = gap) {
                                    UmSheet({}, Modifier.width(162.dp).height(120.dp), tint = retroColor("expense"), paper = SheetPaper.Torn) {
                                        UmText("Expenses", me.undistracted.design.UmTheme.type.sheet)
                                        UmText("8,400", me.undistracted.design.UmTheme.type.figure)
                                    }
                                    UmSheet({}, Modifier.width(162.dp).height(120.dp), paper = SheetPaper.Ruled, tint = retroColor("notes")) {
                                        UmText("Note", me.undistracted.design.UmTheme.type.sheet)
                                        UmText("Ideas for the trip", me.undistracted.design.UmTheme.type.read)
                                    }
                                }
                                androidx.compose.foundation.layout.Row(horizontalArrangement = gap) {
                                    UmSheet({}, Modifier.width(162.dp).height(120.dp), paper = SheetPaper.Folded, tint = retroColor("pocket")) {
                                        UmText("Pocket", me.undistracted.design.UmTheme.type.sheet)
                                        UmText("36", me.undistracted.design.UmTheme.type.figureSm)
                                    }
                                    UmSheetGroup(Modifier.width(162.dp)) {
                                        UmRow("Clock", onClick = {})
                                        UmDivider()
                                        UmRow("Add", onClick = {}, trailing = { UmPlus({}, "Add") })
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        photo = false,
    )
}
