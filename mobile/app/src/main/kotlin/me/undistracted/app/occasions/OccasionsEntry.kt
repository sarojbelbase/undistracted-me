package me.undistracted.app.occasions

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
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
import me.undistracted.data.occasions.allDays
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.model.occasions.dayLabel
import me.undistracted.model.occasions.occasionTitle

@Serializable
data class OccasionsKey(val profile: String? = null) : NavKey

object OccasionsEntry : FeatureEntry {
    override val id = "occasions"
    override val title = R.string.occasions_title
    override val icon = UmIcons.BalloonFill
    override val place = Place.Records
    override val start: NavKey = OccasionsKey()

    // Every special days widget of a profile shows the same people.
    override fun startAt(profile: String?, instance: String?): NavKey = OccasionsKey(profile)

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<OccasionsKey> { OccasionsRoute(it, nav::back) }
    }

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> {
        val wanted = text.trim().lowercase()
        return ws.allDays().map { days ->
            if (wanted.isEmpty()) return@map emptyList()
            days.filter { wanted in it.name.lowercase() }
                .map { SearchHit(id, it.id, occasionTitle(it.name, it.type, it.source), dayLabel(it.month, it.day)) }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = OccasionsDialog(ws, itemId, close)
}

@Composable
private fun OccasionsRoute(key: OccasionsKey, back: () -> Unit) {
    val graph = LocalContext.current.graph
    InProfile(key.profile, R.string.occasions_title, back) { ws, _ ->
        val model = viewModel(key = "occasions-${ws.profileId}") { OccasionsModel(ws, graph.now, ZoneId::systemDefault) }
        OccasionsPage(model, back)
    }
}

/** The screen with its dialog. */
@Composable
internal fun OccasionsPage(model: OccasionsModel, back: () -> Unit) {
    val state by model.state.collectAsStateWithLifecycle()
    // "" adds, an id edits.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }

    // The day may have changed while the app was away, and the contacts may be a day old.
    LifecycleResumeEffect(Unit) {
        model.act(OccasionsAct.Refresh)
        onPauseOrDispose {}
    }

    OccasionsScreen(state) { act ->
        when (act) {
            OccasionsAct.Back -> back()
            OccasionsAct.Add -> editing = ""
            is OccasionsAct.Edit -> editing = act.id
            else -> model.act(act)
        }
    }
    editing?.let { id -> OccasionsDialog(model.workspace, id.ifEmpty { null }) { editing = null } }
}
