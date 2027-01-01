package me.undistracted.app.expense

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object ExpenseEntry : FeatureEntry {
    override val id = "expense"
    override val title = R.string.expense_title
    override val icon = UmIcons.WalletFill
}
