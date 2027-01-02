package me.undistracted.app.quickaccess

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import me.undistracted.app.InProfile
import me.undistracted.app.R
import me.undistracted.app.pocket.openLink

@Composable
internal fun BookmarksRoute(key: BookmarksKey, back: () -> Unit) {
    InProfile(key.profile, R.string.quickaccess_title, back) { ws, _ ->
        // One model for each profile, so nothing that waits can reach another one's list.
        val model = viewModel(key = "bookmarks-${ws.profileId}") { BookmarksModel(ws) }
        BookmarksPage(model, back)
    }
}

/** The screen with its dialog. */
@Composable
internal fun BookmarksPage(model: BookmarksModel, back: () -> Unit) {
    val context = LocalContext.current
    val state by model.state.collectAsStateWithLifecycle()
    // "" adds, an address edits.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }

    BookmarksScreen(state, model.workspace) { act ->
        when (act) {
            BookmarksAct.Back -> back()
            BookmarksAct.Add -> editing = ""
            is BookmarksAct.Edit -> editing = act.url
            is BookmarksAct.Open -> openLink(context, act.url)
            else -> model.act(act)
        }
    }
    editing?.let { url -> BookmarkDialog(model.workspace, url.ifEmpty { null }) { editing = null } }
}
