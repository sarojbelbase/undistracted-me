package me.undistracted.app.subscriptions

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.InProfile
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.app.graph
import me.undistracted.data.store.Workspace
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.design.UmIcons
import me.undistracted.model.time.formatMoney

@Serializable
data class SubscriptionsKey(val profile: String? = null) : NavKey

object SubscriptionsEntry : FeatureEntry {
    override val id = "subscriptions"
    override val title = R.string.subscriptions_title
    override val icon = UmIcons.CreditCard2FrontFill
    override val place = Place.Records
    override val start: NavKey = SubscriptionsKey()

    // Every subscriptions widget of a profile shows the same list.
    override fun startAt(profile: String?, instance: String?): NavKey = SubscriptionsKey(profile)

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<SubscriptionsKey> { SubscriptionsRoute(it, nav::back) }
    }

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> {
        val wanted = text.trim().lowercase()
        return ws.subscriptions.all.map { subs ->
            if (wanted.isEmpty()) return@map emptyList()
            subs.filter { wanted in it.name.lowercase() }
                .map { SearchHit(id, it.id, it.name, formatMoney(it.amount, it.currency.ifEmpty { "USD" })) }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = SubscriptionDialog(ws, itemId, close)
}

@Composable
private fun SubscriptionsRoute(key: SubscriptionsKey, back: () -> Unit) {
    val graph = LocalContext.current.graph
    InProfile(key.profile, R.string.subscriptions_title, back) { ws, _ ->
        // One model for each profile, so nothing that waits can reach another one's list.
        val model = viewModel(key = "subscriptions-${ws.profileId}") {
            SubscriptionsModel(createSavedStateHandle(), ws, graph.now, ZoneId::systemDefault)
        }
        SubscriptionsPage(model, back)
    }
}

/** The screen with its dialogs. */
@Composable
internal fun SubscriptionsPage(model: SubscriptionsModel, back: () -> Unit) {
    val state by model.state.collectAsStateWithLifecycle()
    // "" adds, an id edits.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var settings by rememberSaveable { mutableStateOf(false) }

    // The day may have changed while the app was away.
    LifecycleResumeEffect(Unit) {
        model.act(SubscriptionsAct.Refresh)
        onPauseOrDispose {}
    }

    val act: (SubscriptionsAct) -> Unit = { act ->
        when (act) {
            SubscriptionsAct.Back -> back()
            SubscriptionsAct.Add -> editing = ""
            is SubscriptionsAct.Edit -> editing = act.id
            SubscriptionsAct.OpenSettings -> settings = true
            else -> model.act(act)
        }
    }

    SubscriptionsScreen(state, act)
    editing?.let { id -> SubscriptionDialog(model.workspace, id.ifEmpty { null }) { editing = null } }
    if (settings && !state.loading) SubscriptionsSettingsDialog(state.smallestTotal, act) { settings = false }
}
