package me.undistracted.design.ui

import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmTheme
import me.undistracted.design.UmType

/** An amount in big figures. It gives the raw text: reading it is the feature's. */
@Composable
fun UmAmountField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    currency: String? = null,
    placeholder: String = "0",
    error: String? = null,
    imeAction: ImeAction = ImeAction.Next,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
) {
    UmField(
        value, onValueChange, label, modifier,
        placeholder = placeholder,
        prefix = currency,
        error = error,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = imeAction),
        keyboardActions = keyboardActions,
        textStyle = UmTheme.type.body.copy(
            fontSize = 28.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = (-0.04).em,
            fontFeatureSettings = UmType.TABULAR,
        ),
    )
}
