package me.undistracted.widgets.core

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** What kind of face a size asks for, spec section 10. */
enum class Shape { Tile, Strip, Column, Card, Wide, Tall }

fun shapeOf(w: Dp, h: Dp): Shape = when {
    w < 120.dp && h < 120.dp -> Shape.Tile
    h < 110.dp -> Shape.Strip
    w < 180.dp && h > w -> Shape.Column
    h > 260.dp -> Shape.Tall
    w >= 260.dp -> Shape.Wide
    else -> Shape.Card
}
