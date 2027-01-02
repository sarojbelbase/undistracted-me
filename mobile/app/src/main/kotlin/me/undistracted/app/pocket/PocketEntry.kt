package me.undistracted.app.pocket

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.InProfile
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.model.pocket.searchItems

@Serializable
data class PocketKey(val profile: String? = null) : NavKey

object PocketEntry : FeatureEntry {
    override val id = "pocket"
    override val title = R.string.pocket_title
    override val icon = UmIcons.PocketIcon
    override val place = Place.Records
    override val start: NavKey = PocketKey()

    // One library for a profile: a widget's instance does not pick records.
    override fun startAt(profile: String?, instance: String?): NavKey = PocketKey(profile)

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> =
        combine(ws.pocket.liveItems, ws.pocket.folders) { items, folders ->
            if (text.isBlank()) return@combine emptyList()
            searchItems(items, folders, text).sortedByDescending { it.updatedAt }.map {
                val words = it.title.ifEmpty { it.text }.take(200).replace('\n', ' ')
                SearchHit(id, it.id, words, it.host.ifEmpty { null })
            }
        }

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<PocketKey> { key ->
            InProfile(key.profile, title, nav::back) { ws, _ -> PocketPage(ws, nav::back) }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = PocketDialog(ws, itemId, close)
}
