package me.undistracted.design.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import me.undistracted.design.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.UmTinted
import me.undistracted.design.cssLinearGradient
import me.undistracted.design.hexColor
import me.undistracted.design.paperGrain
import me.undistracted.design.penLineColor
import me.undistracted.design.PenCache
import me.undistracted.design.cssShadow
import me.undistracted.design.umSurface
import me.undistracted.model.look.retroFill

// The one rule: a pen line means it can be pressed. What is only for reading is ink on the page.

/** The paper of a sheet: what it holds can be told by its edge. */
enum class SheetPaper { Plain, Ruled, Torn, Folded }

/** Room inside a sheet. */
val SHEET_PADDING = 18.dp
internal val SHEET_ROW = 60.dp

internal val LocalInSheet = compositionLocalOf { false }

/** The Retro color of a widget type, for the `tint` of a sheet. */
fun retroColor(type: String): Color = hexColor(retroFill(type))

/** How far a press has gone, from 0 to 1. Read it only while drawing. */
@Composable
internal fun rememberSink(): Animatable<Float, *> = remember { Animatable(0f) }

/**
 * [press], sunk from the first touch and let back up. Not with animations off. The touch is
 * watched inside [press], which would otherwise take it first.
 */
@Composable
internal fun Modifier.sinks(sink: Animatable<Float, *>, press: Modifier): Modifier {
    val down = umDuration(90)
    val up = umDuration(150)
    if (down == 0) return then(press)
    return graphicsLayer {
        val scale = 1f - 0.02f * sink.value
        scaleX = scale
        scaleY = scale
    }.then(press).pointerInput(Unit) {
        coroutineScope {
            awaitEachGesture {
                // A touch taken by a control inside, such as a plus, does not sink the sheet.
                awaitFirstDown()
                val going = launch { sink.animateTo(1f, tween(down)) }
                val tapped = waitForUpOrCancellation() != null
                launch {
                    // A quick tap is still seen, a scroll lets go at once.
                    if (tapped) going.join()
                    sink.animateTo(0f, tween(up))
                }
            }
        }
    }
}

/** Presses what is a sheet by itself, such as the face of a widget: it sinks as a sheet does. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Modifier.umPress(name: String, onClick: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    return sinks(
        rememberSink(),
        Modifier
            .combinedClickable(source, indication = null, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = name },
    )
}

/** A sheet that can be pressed. [name] is what TalkBack says. [onHold] opens its options. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun UmSheet(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    name: String? = null,
    seed: String = "",
    paper: SheetPaper = SheetPaper.Plain,
    tint: Color? = null,
    onHold: (() -> Unit)? = null,
    padding: PaddingValues = PaddingValues(SHEET_PADDING),
    content: @Composable ColumnScope.() -> Unit,
) {
    val options = stringResource(R.string.ui_options)
    val source = remember { MutableInteractionSource() }
    val sink = rememberSink()
    UmTinted(tint) {
        val press = Modifier
            .combinedClickable(
                source, indication = null, role = Role.Button,
                onLongClickLabel = options.takeIf { onHold != null }, onLongClick = onHold, onClick = onClick,
            )
            .semantics {
                if (name != null) contentDescription = name
                if (onHold != null) {
                    customActions = listOf(CustomAccessibilityAction(options) { onHold(); true })
                }
            }
        Column(
            modifier.sinks(sink, press).sheetSurface(PenCache.few("sheet", seed), paper) { 1f - sink.value }.padding(padding),
            content = content,
        )
    }
}

/** A sheet that holds rows or controls. It is not pressed itself. Each [UmRow] in it is. */
@Composable
fun UmSheetGroup(modifier: Modifier = Modifier, seed: String = "", content: @Composable ColumnScope.() -> Unit) {
    CompositionLocalProvider(LocalInSheet provides true) {
        Column(modifier.sheetSurface(PenCache.few("sheet", seed), SheetPaper.Plain) { 1f }.padding(vertical = 4.dp), content = content)
    }
}

/** The round add button of a sheet. [count] above 0 is shown in it, as how many there are. */
@Composable
fun UmPlus(onClick: () -> Unit, name: String, modifier: Modifier = Modifier, count: Int = 0) {
    val colors = UmTheme.colors
    val sink = rememberSink()
    val source = remember { MutableInteractionSource() }
    Box(
        modifier
            .size(TOUCH)
            .sinks(
                sink,
                Modifier
                    .combinedClickable(source, indication = null, role = Role.Button, onClick = onClick)
                    .semantics {
                        contentDescription = name
                        if (count > 0) stateDescription = count.toString()
                    },
            ),
        Alignment.Center,
    ) {
        Box(Modifier.size(40.dp).background(colors.pick, CircleShape), Alignment.Center) {
            if (count > 0) {
                UmText(count.toString(), UmTheme.type.row.copy(color = colors.onPick))
            } else {
                UmIcon(UmIcons.PlusLg, colors.onPick, 18.dp)
            }
        }
    }
}

/** A marker stroke behind what is picked, as under the tab in the bar. */
@Composable
fun Modifier.umMarker(seed: String, color: Color): Modifier = background(color, fillShape(seed, 16.dp))

@Composable
private fun Modifier.sheetSurface(seed: String, paper: SheetPaper, lift: () -> Float): Modifier {
    val colors = UmTheme.colors
    val card = UmTheme.card
    val style = UmTheme.look.cardStyle
    val line = if (style == "paper") penLineColor() else colors.cardBorder
    val ink = colors.ink1.copy(alpha = 0.09f)
    if (paper == SheetPaper.Plain || paper == SheetPaper.Ruled) {
        val surface = umSurface(seed, lift, stretched = true).retroEdge(card.shape)
        // Under the name of a sheet, one line for each line of its text.
        val read = UmTheme.type.read
        val name = UmTheme.type.sheet
        if (paper == SheetPaper.Plain) return surface
        return surface.drawWithCache {
            val gap = (read.fontSize * read.lineHeight.value).toPx()
            val first = SHEET_PADDING.toPx() + (name.fontSize * name.lineHeight.value).toPx() + gap
            val side = 10.dp.toPx()
            val width = 1.dp.toPx()
            onDrawWithContent {
                var y = first
                while (y < size.height - side) {
                    drawLine(ink, Offset(side, y), Offset(size.width - side, y), width)
                    y += gap
                }
                drawContent()
            }
        }
    }
    // A torn or folded sheet has its own edge, which no card has.
    val shape = remember(paper) { CutPaper(paper) }
    var out: Modifier = this
    for (s in card.shadows) out = out.cssShadow(card.shape, s, outsideOnly = true, alpha = lift, stretched = true)
    out = out.background(colors.cardBg, shape)
    if (style == "paper") out = out.paperGrain(shape)
    card.gradient?.let { out = out.cssLinearGradient(it, shape) }
    val thick = if (style == "paper") 2.dp else maxOf(card.borderWidth, 1.dp)
    return out.retroEdge(shape).drawWithCache {
        val outline = shape.createOutline(size, layoutDirection, this)
        val stroke = Stroke(thick.toPx())
        val fold = FOLD.toPx()
        val flap = Path().apply {
            moveTo(size.width - fold, 0f)
            lineTo(size.width - fold, fold)
            lineTo(size.width, fold)
        }
        onDrawWithContent {
            drawContent()
            drawOutline(outline, line, style = stroke)
            if (paper == SheetPaper.Folded) drawPath(flap, line, style = stroke)
        }
    }
}

/** A Retro block has no line of its own: a sheet gets a dark edge. */
@Composable
private fun Modifier.retroEdge(shape: Shape): Modifier =
    if (UmTheme.look.cardStyle == "retro") border(1.5.dp, UmTheme.colors.ink1.copy(alpha = 0.6f), shape) else this

private val FOLD: Dp = 20.dp
private val TOOTH: Dp = 6.dp

/** A receipt torn off at the bottom, or a sheet with its top right corner folded. */
private class CutPaper(private val paper: SheetPaper) : Shape {
    override fun createOutline(
        size: Size,
        layoutDirection: androidx.compose.ui.unit.LayoutDirection,
        density: androidx.compose.ui.unit.Density,
    ): androidx.compose.ui.graphics.Outline {
        val dp = density.density
        val r = 10 * dp
        val w = size.width
        val h = size.height
        val path = Path()
        path.moveTo(0f, r)
        path.quadraticTo(0f, 0f, r, 0f)
        if (paper == SheetPaper.Folded) {
            val fold = FOLD.value * dp
            path.lineTo(w - fold, 0f)
            path.lineTo(w, fold)
            path.lineTo(w, h - r)
            path.quadraticTo(w, h, w - r, h)
            path.lineTo(r, h)
            path.quadraticTo(0f, h, 0f, h - r)
        } else {
            path.lineTo(w - r, 0f)
            path.quadraticTo(w, 0f, w, r)
            val tooth = TOOTH.value * dp
            val teeth = (w / (tooth * 2.4f)).toInt().coerceAtLeast(1)
            val step = w / teeth
            path.lineTo(w, h)
            for (i in teeth - 1 downTo 0) {
                path.lineTo(step * i + step / 2, h - tooth)
                path.lineTo(step * i, h)
            }
        }
        path.close()
        return androidx.compose.ui.graphics.Outline.Generic(path)
    }
}
