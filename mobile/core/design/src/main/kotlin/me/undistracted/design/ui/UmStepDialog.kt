package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import me.undistracted.design.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.paperGrain

/** One step: [label] names it in the dots and on "Next: label", [valid] false holds Next. */
class UmStep(
    val label: String,
    val hint: String? = null,
    val valid: Boolean = true,
    val content: @Composable ColumnScope.() -> Unit,
)

/**
 * The twin of StepDialog.jsx as a bottom sheet: one width, one header, one
 * footer. A form that does not fit gets another step, and a dialog with steps
 * keeps its height. With [dirty] every way out asks first. Without [submit] it
 * saves as you go and ends in Done.
 */
@Composable
fun UmStepDialog(
    title: String,
    steps: List<UmStep>,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    @DrawableRes icon: Int? = null,
    submit: String? = null,
    onSubmit: () -> Unit = {},
    anytime: Boolean = false,
    dirty: Boolean = false,
    busy: Boolean = false,
    error: String? = null,
    danger: Boolean = false,
    start: Int = 0,
) {
    var at by rememberSaveable { mutableIntStateOf(start) }
    var leaving by remember { mutableStateOf(false) }
    val index = at.coerceIn(0, steps.lastIndex)
    // Nothing closes a dialog that is saving. Asked again while the question is up: keep.
    val close = {
        when {
            busy -> Unit
            leaving -> leaving = false
            dirty -> leaving = true
            else -> onClose()
        }
    }
    Dialog(close, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        // The scrim of the look is drawn here, not the window's own dim.
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect { window?.setDimAmount(0f) }
        val colors = UmTheme.colors
        val corner = if (isPaper) 12.dp else 20.dp
        val shape = RoundedCornerShape(topStart = corner, topEnd = corner)
        Box(
            Modifier
                .fillMaxSize()
                .background(colors.scrim)
                .pointerInput(close) { detectTapGestures { close() } },
            Alignment.BottomCenter,
        ) {
            var sheet = modifier
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .widthIn(max = 480.dp)
                .fillMaxWidth()
                .clip(shape)
                // Taps on the sheet stay on it.
                .pointerInput(Unit) { detectTapGestures {} }
                .background(colors.modalBg.copy(alpha = 1f), shape)
            if (isPaper) sheet = sheet.paperGrain(shape)
            Column(
                sheet.semantics {
                    paneTitle = title
                    isTraversalGroup = true
                },
            ) {
                Header(title, steps[index].hint ?: subtitle, icon, close)
                StepBody(steps, index, Modifier.weight(1f, fill = false))
                if (error != null) {
                    UmNotice(error, Modifier.padding(start = 20.dp, end = 20.dp, bottom = 14.dp), UmTone.Danger)
                }
                if (steps.size > 1 || submit != null) {
                    UmDivider(seed = "$title footer")
                    if (leaving) {
                        Discard(keep = { leaving = false }, discard = onClose)
                    } else {
                        Footer(
                            steps, index, submit, onSubmit, anytime, busy, danger,
                            cancel = close, done = onClose, go = { at = it },
                        )
                    }
                } else if (leaving) {
                    Discard(keep = { leaving = false }, discard = onClose)
                }
            }
        }
    }
}

@Composable
private fun Header(title: String, subtitle: String?, @DrawableRes icon: Int?, close: () -> Unit) {
    val colors = UmTheme.colors
    Row(
        Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 12.dp, bottom = 8.dp),
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Box(Modifier.size(34.dp).background(colors.pick, fillShape(title, 10.dp)), Alignment.Center) {
                UmIcon(icon, colors.onPick, 16.dp)
            }
        }
        Column(Modifier.weight(1f), Arrangement.spacedBy(1.dp)) {
            UmText(title, UmTheme.type.heading.copy(fontSize = 15.sp), Modifier.semantics { heading() })
            if (subtitle != null) UmText(subtitle, UmTheme.type.caption)
        }
        UmIconButton(UmIcons.XLg, stringResource(R.string.ui_close), close)
    }
}

/** The fields of the step. A step slides in from the side it comes from. */
@Composable
private fun StepBody(steps: List<UmStep>, index: Int, modifier: Modifier) {
    val duration = umDuration(220)
    var from by remember { mutableIntStateOf(index) }
    val move = remember { Animatable(0f) }
    LaunchedEffect(index) {
        if (from == index) return@LaunchedEffect
        val side = if (index > from) 1f else -1f
        from = index
        move.snapTo(side)
        move.animateTo(0f, tween(duration))
    }
    var body = modifier.fillMaxWidth()
    // One height for every step. On a short screen the body gives way and scrolls.
    if (steps.size > 1) body = body.height(336.dp)
    androidx.compose.runtime.key(index) {
        Column(
            body
                .graphicsLayer {
                    translationX = move.value * 14.dp.toPx()
                    alpha = 1f - kotlin.math.abs(move.value)
                }
                .verticalScroll(rememberScrollState())
                .padding(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 20.dp),
            Arrangement.spacedBy(18.dp),
        ) {
            steps[index].content(this)
        }
    }
}

@Composable
private fun Discard(keep: () -> Unit, discard: () -> Unit) {
    UmNotice(stringResource(R.string.ui_discard_text), Modifier.padding(horizontal = 20.dp, vertical = 8.dp), UmTone.Warn) {
        UmButton(stringResource(R.string.ui_discard_keep), keep, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
        UmButton(stringResource(R.string.ui_discard_confirm), discard, kind = UmButtonKind.Danger, size = UmButtonSize.Sm)
    }
}

@Composable
private fun Footer(
    steps: List<UmStep>,
    index: Int,
    submit: String?,
    onSubmit: () -> Unit,
    anytime: Boolean,
    busy: Boolean,
    danger: Boolean,
    cancel: () -> Unit,
    done: () -> Unit,
    go: (Int) -> Unit,
) {
    val many = steps.size > 1
    val last = index == steps.lastIndex
    // A step can be opened when nothing before it still needs an answer.
    fun canGo(to: Int) = steps.take(to).all { it.valid }
    val mainFirst = submit != null && (last || anytime)
    FooterRow(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)) {
        Box {
            if (index > 0) {
                UmButton(stringResource(R.string.ui_back), { go(index - 1) }, kind = UmButtonKind.Ghost, icon = UmIcons.ArrowLeft)
            } else if (submit != null) {
                UmButton(stringResource(R.string.ui_cancel), cancel, kind = UmButtonKind.Ghost, enabled = !busy)
            }
        }
        Box { if (many) Dots(steps, index, ::canGo, go, Modifier) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!last) {
                val next = steps[index + 1].label
                UmButton(
                    if (mainFirst) next else stringResource(R.string.ui_next, next),
                    { go(index + 1) },
                    kind = if (mainFirst) UmButtonKind.Secondary else UmButtonKind.Primary,
                    enabled = canGo(index + 1),
                )
            }
            if (mainFirst) {
                UmButton(
                    submit!!,
                    onSubmit,
                    kind = if (danger) UmButtonKind.Danger else UmButtonKind.Primary,
                    enabled = !busy && steps.all { it.valid },
                )
            }
            if (last && submit == null) {
                UmButton(stringResource(R.string.ui_done), done, kind = UmButtonKind.Primary)
            }
        }
    }
}

/**
 * The start side, the dots and the end side in one row, the dots in the middle of
 * what is left. Buttons too wide for that go on a row of their own, as on a phone
 * in the extension, so a long label is never cut off.
 */
@Composable
private fun FooterRow(modifier: Modifier, content: @Composable () -> Unit) {
    Layout(content, modifier) { parts, constraints ->
        val free = constraints.copy(minWidth = 0, minHeight = 0)
        val (start, dots, end) = parts.map { it.measure(free) }
        val width = constraints.maxWidth
        val gap = 8.dp.roundToPx()
        val one = start.width + dots.width + end.width + 2 * gap <= width
        val top = maxOf(start.height, dots.height, if (one) end.height else 0)
        layout(width, if (one) top else top + end.height) {
            start.placeRelative(0, (top - start.height) / 2)
            val middle = ((width - dots.width) / 2)
                .coerceAtMost(if (one) width - end.width - gap - dots.width else width - dots.width)
                .coerceAtLeast(start.width + gap)
            dots.placeRelative(middle, (top - dots.height) / 2)
            end.placeRelative(width - end.width, if (one) (top - end.height) / 2 else top)
        }
    }
}

/** Where you are in the steps, and a way to jump. */
@Composable
private fun Dots(steps: List<UmStep>, index: Int, canGo: (Int) -> Boolean, go: (Int) -> Unit, modifier: Modifier) {
    val colors = UmTheme.colors
    Row(modifier) {
        steps.forEachIndexed { i, step ->
            val name = stringResource(R.string.ui_step_at, i + 1, steps.size, step.label)
            Box(
                Modifier
                    .size(TOUCH)
                    .clickable(enabled = canGo(i), role = Role.Tab) { go(i) }
                    .semantics {
                        contentDescription = name
                        selected = i == index
                    },
                Alignment.Center,
            ) {
                if (i == index) Dot(colors.pick, 18.dp) else Dot(colors.ink1.copy(alpha = 0.18f), 6.dp)
            }
        }
    }
}
