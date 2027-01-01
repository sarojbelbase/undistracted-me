package me.undistracted.model.expense

// The categories and the ranges of the expense widget: the words of app/constants/defaults.js and
// the table RANGE_CONFIG of app/widgets/expense/useExpenses.js.

data class ExpenseCategory(val id: String, val label: String, val description: String)

val DEFAULT_CATEGORIES: List<ExpenseCategory> = listOf(
    ExpenseCategory("bills", "Bills & Utilities", "Electricity, water, internet, phone, subscriptions"),
    ExpenseCategory("rent", "Rent", "Monthly rent, housing loan, property tax"),
    ExpenseCategory("groceries", "Groceries", "Supermarket, household supplies, pantry"),
    ExpenseCategory("health", "Health", "Doctor, pharmacy, gym, wellness"),
    ExpenseCategory("food", "Food & Drinks", "Meals, coffee, snacks, dining out"),
    ExpenseCategory("shopping", "Shopping", "Clothes, accessories, retail purchases"),
    ExpenseCategory("tech", "Gadgets", "Gadgets, accessories, repairs, software"),
    ExpenseCategory("gifts", "Gifts", "Presents, donations, celebrations"),
    ExpenseCategory("transport", "Transport", "Bus, train, fuel, parking, rideshare"),
    ExpenseCategory("travel", "Travel", "Flights, hotels, tours, holidays"),
    ExpenseCategory("work", "Work/Study", "Office supplies, printing, freelancing costs"),
    ExpenseCategory("insurance", "Insurance", "Health, car, life, home insurance"),
    ExpenseCategory("entertainment", "Entertainment", "Movies, games, concerts, hobbies"),
    ExpenseCategory("other", "Other", "Anything else that doesn't fit above"),
)

/** Port of getCategoryInfo: an id that is no category is Other. */
fun categoryInfo(catId: String?): ExpenseCategory =
    DEFAULT_CATEGORIES.firstOrNull { it.id == catId } ?: DEFAULT_CATEGORIES.first { it.id == "other" }

data class RangeConfig(val budgetKey: String, val label: String, val periodLabel: String)

val RANGE_CONFIG: Map<String, RangeConfig> = mapOf(
    "week" to RangeConfig("weekBudget", "Weekly", "This week spending"),
    "month" to RangeConfig("monthBudget", "Monthly", "This month spending"),
    "year" to RangeConfig("yearBudget", "Yearly", "This year spending"),
)
