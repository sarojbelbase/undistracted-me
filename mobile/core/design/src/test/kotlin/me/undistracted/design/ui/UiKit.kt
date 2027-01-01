package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.unit.dp
import me.undistracted.design.Look
import me.undistracted.design.Shots
import me.undistracted.design.UmTheme
import org.junit.Assert.assertTrue

/** A sheet of [content] in the four styles by day and night, on the page of the look. */
fun uiSheet(name: String, content: @Composable ColumnScope.() -> Unit) = Shots.sheet(
    name,
    listOf("paper", "glass", "retro", "solid").flatMap { style ->
        listOf(false, true).map { dark ->
            "$style ${if (dark) "dark" else "light"}" to @Composable { Themed(style, dark, content) }
        }
    },
)

@Composable
fun Themed(style: String = "paper", dark: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    UmTheme(Look(style, if (dark) "dark" else "light", "Cocoa", "nord"), dark) {
        Column(
            Modifier.width(360.dp).background(UmTheme.colors.pageBg).background(UmTheme.colors.cardBg).padding(12.dp),
            Arrangement.spacedBy(8.dp),
            content = content,
        )
    }
}

/** Every control on screen is at least 48 dp each way, says what it is and has a name. */
fun ComposeContentTestRule.assertControls(atLeast: Int = 1) {
    val control = SemanticsMatcher("can be used") {
        SemanticsActions.OnClick in it.config || SemanticsActions.SetText in it.config
    }
    val nodes = onAllNodes(control).fetchSemanticsNodes()
    assertTrue("found ${nodes.size} controls, wanted $atLeast", nodes.size >= atLeast)
    for (node in nodes) {
        val config = node.config
        val name = (config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
            config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }).joinToString(" ")
        assertTrue("a control has no name: $config", name.isNotBlank())
        val min = 47.5f * node.layoutInfo.density.density
        assertTrue("$name is ${node.size} px", node.size.width >= min && node.size.height >= min)
        val role = SemanticsProperties.Role in config || SemanticsActions.SetText in config
        assertTrue("$name has no role", role)
    }
}
