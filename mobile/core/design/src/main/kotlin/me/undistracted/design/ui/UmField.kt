package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import me.undistracted.design.UmTheme

/** The face of a field: the panel of the look with its edge. */
@Composable
internal fun Modifier.umFieldFace(seed: String, focused: Boolean, error: Boolean = false): Modifier {
    val colors = UmTheme.colors
    val fill = if (UmTheme.look.cardStyle == "glass") Color.White.copy(alpha = if (UmTheme.dark) 0.12f else 0.45f) else colors.panelBg
    val radius = if (isPaper) 7.dp else 12.dp
    val face = background(fill, RoundedCornerShape(radius))
    return when {
        error -> face.border(1.5.dp, colors.danger, RoundedCornerShape(radius))
        focused -> face.border(1.5.dp, colors.accent, RoundedCornerShape(radius))
        else -> face.umEdge(edgeColor(colors.inputBorder), radius, seed)
    }
}

/** A field of a dialog: its name on top, the control under it (.step-field). */
@Composable
fun UmField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    singleLine: Boolean = true,
    minLines: Int = 1,
    @DrawableRes icon: Int? = null,
    prefix: String? = null,
    error: String? = null,
    enabled: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    textStyle: TextStyle = UmTheme.type.body,
    showLabel: Boolean = true,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = UmTheme.colors
    var focused by remember { mutableStateOf(false) }
    Column(modifier.fillMaxWidth().alpha(if (enabled) 1f else DISABLED_ALPHA), Arrangement.spacedBy(6.dp)) {
        // The field itself carries the name, so it is said once.
        if (showLabel) UmText(label, UmTheme.type.label, Modifier.clearAndSetSemantics {})
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            enabled = enabled,
            singleLine = singleLine,
            minLines = minLines,
            textStyle = textStyle,
            cursorBrush = SolidColor(colors.accent),
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            modifier = Modifier
                .fillMaxWidth()
                .onFocusChanged { focused = it.isFocused }
                .semantics {
                    contentDescription = label
                    if (error != null) error(error)
                },
            decorationBox = { inner ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = TOUCH).umFieldFace(label, focused, error != null).padding(horizontal = 12.dp, vertical = if (trailing == null) 8.dp else 0.dp),
                    Arrangement.spacedBy(6.dp),
                    Alignment.CenterVertically,
                ) {
                    if (icon != null) UmIcon(icon, colors.ink4, 14.dp)
                    if (prefix != null) UmText(prefix, textStyle.copy(color = colors.ink5))
                    Box(Modifier.weight(1f)) {
                        // An example must not look like an answer.
                        if (value.isEmpty() && placeholder.isNotEmpty()) {
                            UmText(placeholder, textStyle.copy(color = colors.ink5), Modifier.clearAndSetSemantics {})
                        }
                        inner()
                    }
                    trailing?.invoke()
                }
            },
        )
        if (error != null) UmText(error, UmTheme.type.caption.copy(color = colors.danger))
    }
}
