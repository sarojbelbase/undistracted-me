package me.undistracted.widgets

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import me.undistracted.data.profile.Profile
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.SettingsSource
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WidgetSettingsPage
import org.junit.After
import org.junit.Rule
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

fun profile(id: String, name: String) =
    Profile(id, name, "Rose", "person", home = id == "home", guessed = false, createdAt = 0, account = null)

/** The settings page over a real database, with the profiles a test gives it. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], application = TestApp::class, qualifiers = "w411dp-h4000dp-mdpi")
abstract class SettingsTest : CoreTest() {
    @get:Rule
    val compose = createComposeRule()

    var people = listOf(profile("home", "Home"))
    val others = mutableMapOf<String, Workspace>()
    val opened = mutableListOf<String>()
    var styles = 0
    private var shown by mutableStateOf(true)

    /** Sets what is on screen, which is gone again before the database closes. */
    fun content(what: @Composable () -> Unit) = compose.setContent { if (shown) what() }

    // Runs before close() of CoreTest.
    @After
    fun leave() {
        shown = false
        quiet()
        others.values.forEach { it.close() }
    }

    fun source(): SettingsSource {
        val real = pusher()
        return object : SettingsSource by real {
            override suspend fun profiles() = people
            override suspend fun workspace(profileId: String) = others[profileId] ?: real.workspace(profileId)
            override suspend fun style(ws: Workspace) = real.style(ws)
            override suspend fun changed() = real.changed()
        }
    }

    fun page(type: String, appWidgetId: Int? = null, source: SettingsSource = source(), width: Int = 411) {
        content {
            UmTheme(Look("paper", "light", "Cocoa", "nord"), false) {
                Column(Modifier.width(width.dp).background(UmTheme.colors.pageBg).verticalScroll(rememberScrollState())) {
                    WidgetSettingsPage(type, appWidgetId, source, { feature, _ -> opened += feature }, { styles++ })
                }
            }
        }
        ready(hasText("Color"))
    }

    /** Lets the database and the screen catch up until [what] holds. */
    fun settle(what: () -> Boolean) = compose.waitUntil(10_000) {
        ShadowLooper.idleMainLooper()
        what()
    }

    fun ready(matcher: SemanticsMatcher) = settle {
        compose.onAllNodes(matcher, useUnmergedTree = false).fetchSemanticsNodes().isNotEmpty()
    }

    /** One choice of the row named [row]. */
    fun pick(row: String, choice: String) {
        val matcher = hasText(choice) and hasAnyAncestor(hasContentDescription(row))
        ready(matcher)
        compose.onNode(matcher).performClick()
        compose.waitForIdle()
    }

    /** Opens the list of [row] and taps [choice] in it. */
    fun select(row: String, choice: String) {
        open(row)
        compose.onNode(hasText(choice) and SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).performClick()
        compose.waitForIdle()
    }

    fun open(row: String) {
        ready(hasContentDescription(row))
        compose.onNodeWithContentDescription(row).performClick()
        compose.waitForIdle()
    }

    /** The live registers under [prefix], as their stored words. */
    fun stored(prefix: String): Map<String, String> = kotlinx.coroutines.runBlocking {
        ws.regs.tableNow(prefix).mapValues { it.value.value.toString() }
    }

    /** Waits for the writes of a tap, then gives what is stored under [prefix]. */
    fun written(prefix: String, count: Int = 1): Map<String, String> {
        settle { stored(prefix).size >= count }
        return stored(prefix)
    }

    /** Time for a write that must not happen. */
    fun quiet() = repeat(10) {
        ShadowLooper.idleMainLooper()
        Thread.sleep(20)
        compose.waitForIdle()
    }
}
