package me.undistracted.design.ui

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import me.undistracted.design.R
import me.undistracted.design.UmIcons

/** The search box over a list: a glass and a way to clear it. */
@Composable
fun UmSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: String = stringResource(R.string.ui_search),
    placeholder: String = label,
) {
    UmField(
        value, onValueChange, label, modifier,
        placeholder = placeholder,
        icon = UmIcons.Search,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        showLabel = false,
        trailing = if (value.isEmpty()) {
            null
        } else {
            { UmIconButton(UmIcons.XLg, stringResource(R.string.ui_clear), { onValueChange("") }) }
        },
    )
}
