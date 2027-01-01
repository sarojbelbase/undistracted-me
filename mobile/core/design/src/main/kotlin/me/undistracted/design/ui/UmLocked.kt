package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import me.undistracted.design.R
import me.undistracted.design.UmTheme

/** The way to the setting that decides: "Go to Appearance". */
data class UmGo(val label: String, val run: () -> Unit)

/** Under the control and ending with it, or over it when there is no room. */
private object Beside : PopupPositionProvider {
    override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize): IntOffset {
        val x = (anchorBounds.right - popupContentSize.width).coerceIn(0, maxOf(0, windowSize.width - popupContentSize.width))
        val below = anchorBounds.bottom
        val y = if (below + popupContentSize.height <= windowSize.height) below else anchorBounds.top - popupContentSize.height
        return IntOffset(x, maxOf(0, y))
    }
}

/**
 * The twin of Locked.jsx: a control another setting decides about. It stays where
 * it is, greyed out, and a tap says why and leads to that setting.
 */
@Composable
fun UmLocked(
    locked: Boolean,
    name: String,
    why: String,
    modifier: Modifier = Modifier,
    go: UmGo? = null,
    content: @Composable () -> Unit,
) {
    var hint by remember { mutableStateOf(false) }
    val said = stringResource(R.string.ui_locked, name, why)
    Box(modifier) {
        val what = if (locked) {
            Modifier.alpha(LOCKED_ALPHA).focusProperties { onEnter = { cancelFocusChange() } }.focusGroup().clearAndSetSemantics {}
        } else {
            Modifier
        }
        Box(what) { CompositionLocalProvider(LocalLocked provides locked, content) }
        if (locked) {
            Box(
                Modifier
                    .matchParentSize()
                    .clickable(role = Role.Button) { hint = true }
                    .semantics { contentDescription = said },
            )
        }
        if (locked && hint) {
            val colors = UmTheme.colors
            Popup(popupPositionProvider = Beside, onDismissRequest = { hint = false }, properties = PopupProperties(focusable = true)) {
                Column(
                    Modifier
                        .widthIn(max = 230.dp)
                        .background(colors.modalBg, RoundedCornerShape(12.dp))
                        .border(1.dp, colors.border, RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    Arrangement.spacedBy(6.dp),
                    Alignment.Start,
                ) {
                    UmText(why, UmTheme.type.caption.copy(color = colors.ink2))
                    if (go != null) {
                        UmButton(go.label, { hint = false; go.run() }, kind = UmButtonKind.Soft, size = UmButtonSize.Sm)
                    }
                }
            }
        }
    }
}
