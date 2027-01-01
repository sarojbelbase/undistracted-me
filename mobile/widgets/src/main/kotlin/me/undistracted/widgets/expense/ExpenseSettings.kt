package me.undistracted.widgets.expense

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.model.expense.RANGE_CONFIG
import me.undistracted.model.expense.parseAmount
import me.undistracted.model.shared.Shared
import me.undistracted.model.time.getCurrencySymbol
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.SelectRow
import me.undistracted.widgets.core.WidgetPanel

/** Currency, what the card adds up and its budget. The file of the list stays in the app's screen. */
object ExpensePanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        fun stored(field: String, other: String) =
            (scope.settings[field] as? JsonPrimitive)?.content?.ifEmpty { null } ?: other
        val currency = stored("currency", "USD")
        val range = stored("timeRange", "week").takeIf { it in RANGE_CONFIG } ?: "week"

        SelectRow(
            stringResource(R.string.w_expense_currency),
            stringResource(R.string.w_expense_currency_hint),
            (listOf(currency) + Shared.currencies.items.map { it.code }).distinct().map { code ->
                val name = Shared.currencies.items.firstOrNull { it.code == code }?.name
                UmOption(code, name?.let { "$code · $it" } ?: code)
            },
            currency,
        ) { scope.set("currency", JsonPrimitive(it)) }

        SegmentedRow(
            stringResource(R.string.w_expense_track),
            stringResource(R.string.w_expense_track_hint),
            listOf(
                UmOption("week", stringResource(R.string.w_expense_track_week)),
                UmOption("month", stringResource(R.string.w_expense_track_month)),
                UmOption("year", stringResource(R.string.w_expense_track_year)),
            ),
            range,
        ) { scope.set("timeRange", JsonPrimitive(it)) }

        val key = RANGE_CONFIG.getValue(range).budgetKey
        val label = stringResource(
            when (range) {
                "month" -> R.string.w_expense_budget_month
                "year" -> R.string.w_expense_budget_year
                else -> R.string.w_expense_budget_week
            },
        )
        // The field keeps what is typed: "12," is on the way to an amount.
        var typed by rememberSaveable(scope.key.instanceId, range) { mutableStateOf(stored(key, "")) }
        Column(Modifier.fillMaxWidth()) {
            UmRow(label, description = stringResource(R.string.w_expense_budget_hint))
            UmField(
                typed,
                {
                    typed = it
                    scope.set(key, JsonPrimitive(parseAmount(it)?.stripTrailingZeros()?.toPlainString().orEmpty()))
                },
                label,
                placeholder = stringResource(R.string.w_expense_no_limit),
                showLabel = false,
                prefix = getCurrencySymbol(currency),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            )
        }

        UmRow(stringResource(R.string.w_data_row), icon = UmIcons.Folder2, onClick = { scope.openFeature(null) })
    }
}
