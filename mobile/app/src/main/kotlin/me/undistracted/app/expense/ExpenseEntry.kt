package me.undistracted.app.expense

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.FeatureEntry
import me.undistracted.app.InProfile
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.app.graph
import me.undistracted.app.quick.LocalWidgetInstance
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.model.expense.Expense
import me.undistracted.model.expense.categoryInfo
import me.undistracted.model.time.formatAmount
import me.undistracted.sync.Merge

@Serializable
data class ExpenseKey(val profile: String? = null, val list: String? = null) : NavKey

private val FOUND_DAY = DateTimeFormatter.ofPattern("MMM d, uuuu", Locale.ENGLISH)

object ExpenseEntry : FeatureEntry {
    override val id = "expense"
    override val title = R.string.expense_title
    override val icon = UmIcons.WalletFill
    override val place = Place.Records
    override val start: NavKey = ExpenseKey()

    override fun startAt(profile: String?, instance: String?): NavKey = ExpenseKey(profile, instance)

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<ExpenseKey> { ExpenseRoute(it, nav::back) }
    }

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> {
        val wanted = text.trim().lowercase()
        return ws.regs.table("x/").map { regs ->
            if (wanted.isEmpty()) return@map emptyList()
            regs.entries
                .filter { (path, reg) -> !path.endsWith("/${Merge.ORDER}") && Merge.isLive(path, reg) }
                .mapNotNull { (_, reg) -> (reg.value as? JsonObject)?.let(Expense::read) }
                .filter { "${categoryInfo(it.category).label} ${it.note.orEmpty()}".lowercase().contains(wanted) }
                .sortedByDescending { it.createdAt }
                .map { e ->
                    val label = categoryInfo(e.category).label
                    val day = e.createdAt?.let { Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault()).format(FOUND_DAY) }
                    SearchHit(
                        feature = id,
                        itemId = e.id,
                        title = e.note ?: label,
                        detail = listOfNotNull(formatAmount(e.value, e.currency.orEmpty()), day).joinToString(" · "),
                    )
                }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) =
        ExpenseDialog(ws, LocalWidgetInstance.current, itemId, close)
}

@Composable
private fun ExpenseRoute(key: ExpenseKey, back: () -> Unit) {
    val graph = LocalContext.current.graph
    InProfile(key.profile, R.string.expense_title, back) { ws, asked ->
        // One model for each profile, so nothing that waits can reach another one's list.
        val model = viewModel(key = "expense-${ws.profileId}") {
            // The list a widget named counts only in the profile it named.
            ExpenseModel(createSavedStateHandle(), ws, graph.now, ZoneId::systemDefault, key.list.takeIf { asked })
        }
        ExpensePage(model, back)
    }
}
