package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme
import me.undistracted.design.toPath
import me.undistracted.model.look.penRule

/** A line between two rows: 1 dp, on paper ruled with the pen. */
@Composable
fun UmDivider(modifier: Modifier = Modifier, seed: String = "rule") {
    val color = UmTheme.colors.divider
    if (isPaper) {
        val ink = UmTheme.colors.ink3.copy(alpha = 0.42f)
        Box(
            modifier.fillMaxWidth().height(3.dp).drawWithCache {
                val path = penRule((size.width / density).toDouble().coerceAtLeast(8.0), 1.5, seed).toPath(density)
                onDrawBehind { drawPath(path, ink) }
            },
        )
    } else {
        Box(modifier.fillMaxWidth().height(1.dp).background(color))
    }
}

/** The twin of SettingsSection.jsx: a titled group, with an optional control at the end of the title. */
@Composable
fun UmSection(
    title: String,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            UmText(title, UmTheme.type.label, Modifier.weight(1f).semantics { heading() })
            action?.invoke()
        }
        content()
    }
}
