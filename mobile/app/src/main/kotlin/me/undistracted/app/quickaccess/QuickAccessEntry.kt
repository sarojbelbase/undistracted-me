package me.undistracted.app.quickaccess

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.Place
import me.undistracted.app.R
import me.undistracted.app.SearchHit
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.model.bookmark.getHostname

@Serializable
data class BookmarksKey(val profile: String? = null) : NavKey

/** "Bookmarks", in the place of Top sites: the synced bookmarks of the extension. */
object QuickAccessEntry : FeatureEntry {
    override val id = "quickAccess"
    override val title = R.string.quickaccess_title
    override val icon = UmIcons.Grid3x3GapFill
    override val place = Place.Records
    override val start: NavKey = BookmarksKey()

    // Every bookmarks widget of a profile shows the same list.
    override fun startAt(profile: String?, instance: String?): NavKey = BookmarksKey(profile)

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<BookmarksKey> { BookmarksRoute(it, nav::back) }
    }

    override fun search(ws: Workspace, text: String): Flow<List<SearchHit>> {
        val wanted = text.trim().lowercase()
        return ws.bookmarks.all.map { all ->
            if (wanted.isEmpty()) return@map emptyList()
            all.filter { wanted in it.name.lowercase() || wanted in it.url.lowercase() }
                .map { SearchHit(id, it.url, it.name, getHostname(it.url)) }
        }
    }

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) = BookmarkDialog(ws, itemId, close)
}
