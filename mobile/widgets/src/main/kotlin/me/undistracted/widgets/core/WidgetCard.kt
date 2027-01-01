package me.undistracted.widgets.core

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.ContentScale
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import me.undistracted.design.WidgetTheme

/**
 * The card of the look: its background, its line and its padding. With [onClick] the whole
 * card is one target and needs a [description].
 */
@Composable
fun WidgetCard(
    theme: WidgetTheme,
    box: FaceBox,
    onClick: Action? = null,
    description: String? = null,
    padded: Boolean = true,
    alignment: Alignment = Alignment.TopStart,
    content: @Composable () -> Unit,
) {
    var card = GlanceModifier.fillMaxSize().background(
        ImageProvider(theme.card),
        ContentScale.FillBounds,
        theme.tint?.let { ColorFilter.tint(it) },
    )
    if (onClick != null) card = card.clickable(onClick)
    if (description != null) card = card.semantics { contentDescription = description }
    Box(card) {
        theme.edge?.let { edge ->
            Image(
                ImageProvider(edge),
                contentDescription = null,
                modifier = GlanceModifier.fillMaxSize(),
                contentScale = ContentScale.FillBounds,
                colorFilter = theme.edgeTint?.let { ColorFilter.tint(it) },
            )
        }
        val x = if (padded) box.padX else 0.dp
        val y = if (padded) box.padY else 0.dp
        Box(GlanceModifier.fillMaxSize().padding(horizontal = x, vertical = y), contentAlignment = alignment) { content() }
    }
}
