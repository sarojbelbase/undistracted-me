package me.undistracted.app.countdown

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
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons

@Serializable
data class CountdownKey(val profile: String? = null, val instance: String? = null) : NavKey

object CountdownEntry : FeatureEntry {
    override val id = "countdown"
    override val title = R.string.countdown_title
    override val icon = UmIcons.HourglassSplit
    override val place = Place.Records
    override val start: NavKey = CountdownKey()

    override fun startAt(profile: String?, instance: String?): NavKey = CountdownKey(profile, instance)

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<CountdownKey> { CountdownRoute(it, nav::back) }
    }

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> {
        val wanted = text.trim().lowercase()
        return ws.countdowns.all.map { all ->
            if (wanted.isEmpty()) return@map emptyList()
            all.filter { wanted in it.title.lowercase() }.map { SearchHit(id, it.id, it.title, it.targetDate) }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = CountdownDialog(ws, itemId, close)
}

@Composable
private fun CountdownRoute(key: CountdownKey, back: () -> Unit) {
    val graph = LocalContext.current.graph
    InProfile(key.profile, R.string.countdown_title, back) { ws, _ ->
        // One model for each profile and widget.
        val model = viewModel(key = "countdown-${ws.profileId}-${key.instance}") {
            CountdownModel(createSavedStateHandle(), ws, key.instance, graph.now, ZoneId::systemDefault)
        }
        CountdownPage(model, back)
    }
}

/** The screen with its dialog. */
@Composable
internal fun CountdownPage(model: CountdownModel, back: () -> Unit) {
    val state by model.state.collectAsStateWithLifecycle()
    // "" adds, an id edits.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }

    // The day may have changed while the app was away.
    LifecycleResumeEffect(Unit) {
        model.act(CountdownAct.Refresh)
        onPauseOrDispose {}
    }

    CountdownScreen(state) { act ->
        when (act) {
            CountdownAct.Back -> back()
            CountdownAct.Add -> editing = ""
            is CountdownAct.Edit -> editing = act.id
            else -> model.act(act)
        }
    }
    editing?.let { id -> CountdownDialog(model.workspace, id.ifEmpty { null }) { editing = null } }
}
