package me.undistracted.widgets.core

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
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
    // The card fills the whole box, and says that it rounds itself so that a launcher does not cut it again.
    var card = GlanceModifier.fillMaxSize().appWidgetBackground().background(
        ImageProvider(theme.card),
        ContentScale.FillBounds,
        theme.tint?.let { ColorFilter.tint(it) },
    )
    val radius = theme.radius
    card = if (radius != null) card.cornerRadius(radius) else card.cornerRadius(me.undistracted.design.R.dimen.um_card_radius)
    if (onClick != null) card = card.clickable(onClick)
    if (description != null) card = card.semantics { contentDescription = description }
    Box(card) {
        theme.line(box.w, box.h)?.let { line ->
            Image(
                ImageProvider(line),
                contentDescription = null,
                modifier = GlanceModifier.fillMaxSize(),
                contentScale = ContentScale.FillBounds,
            )
        }
        val x = if (padded) box.padX else 0.dp
        val y = if (padded) box.padY else 0.dp
        Box(GlanceModifier.fillMaxSize().padding(horizontal = x, vertical = y), contentAlignment = alignment) { content() }
    }
}
