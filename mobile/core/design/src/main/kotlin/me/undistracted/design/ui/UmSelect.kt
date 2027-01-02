package me.undistracted.design.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme

private const val SEARCH_THRESHOLD = 10

/** The twin of Select.jsx: a pill that opens the menu of the look. A long list can be searched. */
@Composable
fun <T> UmSelect(
    options: List<UmOption<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
) {
    val colors = UmTheme.colors
    var open by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var width by remember { mutableStateOf(0) }
    val (picked, move) = rememberMoved(selected)
    val current = options.firstOrNull { it.value == picked }?.label ?: stringResource(R.string.ui_select)
    fun close() {
        open = false
        query = ""
    }
    Box(modifier.fillMaxWidth().onSizeChanged { width = it.width }) {
        Row(
            Modifier
                .fillMaxWidth()
                .alpha(if (enabled) 1f else DISABLED_ALPHA)
                .umPress({ open = true }, enabled, Role.DropdownList)
                .semantics {
                    contentDescription = label
                    stateDescription = current
                }
                .umFieldFace(label, open)
                .heightIn(min = TOUCH)
                .padding(horizontal = 12.dp, vertical = 8.dp),
            Arrangement.spacedBy(6.dp),
            Alignment.CenterVertically,
        ) {
            if (icon != null) UmIcon(icon, colors.ink4, 14.dp)
            UmText(current, UmTheme.type.body.copy(fontSize = 13.sp), Modifier.weight(1f))
            UmIcon(UmIcons.ChevronRight, colors.ink4, 12.dp, Modifier.rotate(if (open) 270f else 90f))
        }
        DropdownMenu(
            expanded = open,
            onDismissRequest = ::close,
            modifier = Modifier.width(with(LocalDensity.current) { width.toDp() }),
            shape = RoundedCornerShape(12.dp),
            containerColor = colors.modalBg,
            border = BorderStroke(1.dp, colors.border),
        ) {
            if (options.size > SEARCH_THRESHOLD) {
                UmSearchField(query, { query = it }, Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
            }
            val shown = options.filter { it.label.contains(query.trim(), ignoreCase = true) }
            shown.forEach { option ->
                val on = option.value == picked
                DropdownMenuItem(
                    text = { UmText(option.label, UmTheme.type.body.copy(fontSize = 13.sp, color = colors.ink2)) },
                    onClick = {
                        close()
                        move(option.value)
                        onSelect(option.value)
                    },
                    trailingIcon = if (on) ({ UmIcon(UmIcons.Check2, colors.accent, 14.dp) }) else null,
                    modifier = Modifier.semantics { this.selected = on },
                )
            }
            if (shown.isEmpty()) {
                UmText(stringResource(R.string.ui_no_matches), UmTheme.type.caption, Modifier.padding(12.dp))
            }
        }
    }
}
