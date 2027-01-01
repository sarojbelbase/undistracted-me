package me.undistracted.app

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import me.undistracted.data.store.Workspace

/** Where a feature is listed. */
enum class Place { Records, Settings, Hidden }

/** One thing the search found. */
data class SearchHit(val feature: String, val itemId: String, val title: String, val detail: String? = null)

/** A card on Today. The lowest [rank] is on top. */
class TodayCard(val rank: Int, val content: @Composable (ws: Workspace, nav: Nav) -> Unit)

/** What a screen can do with navigation. */
interface Nav {
    fun open(key: NavKey)
    fun back()
}

/** One feature of the app. Each lives in its own folder and is listed in [FeatureRegistry]. */
interface FeatureEntry {
    /** The widget type of the extension. It is the extra `feature` of the intents. */
    val id: String

    @get:StringRes
    val title: Int

    @get:DrawableRes
    val icon: Int

    val place: Place get() = Place.Hidden

    /** The screen its row in Records or Settings opens. */
    val start: NavKey? get() = null

    /** [start] as a widget asks for it: of its [profile] and its [instance]. */
    fun startAt(profile: String?, instance: String?): NavKey? = start

    fun search(ws: Workspace, text: String): Flow<List<SearchHit>> = flowOf(emptyList())

    fun EntryProviderScope<NavKey>.screens(nav: Nav) {}

    val today: TodayCard? get() = null

    /** Add ([itemId] null) or edit. */
    @Composable
    fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) {
        LaunchedEffect(Unit) { close() }
    }
}
