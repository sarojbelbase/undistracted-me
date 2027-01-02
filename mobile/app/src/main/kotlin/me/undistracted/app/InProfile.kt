package me.undistracted.app

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import me.undistracted.app.settings.accounts.SettingsPage
import me.undistracted.data.store.Workspace
import me.undistracted.design.ui.UmNotice

private class Shown(val ws: Workspace, val asked: Boolean, val otherName: String?)

/**
 * The records of one screen: those of [wanted], or of the profile in use when it is null or
 * is not on this phone. A profile that is not the one in use is named above the screen.
 * [content] also learns if it got the profile that was asked for.
 */
@Composable
internal fun InProfile(
    wanted: String?,
    @StringRes title: Int,
    back: () -> Unit,
    content: @Composable (ws: Workspace, asked: Boolean) -> Unit,
) {
    val graph = LocalContext.current.graph
    val flow = remember(wanted) {
        // Made in the flow, so the database is not opened on the main thread.
        flow {
            val profiles = graph.profiles
            emitAll(
                combine(profiles.all, profiles.active) { all, active ->
                    (all.firstOrNull { it.id == wanted } ?: active) to active.id
                }
                    .distinctUntilChanged()
                    .map { (profile, active) ->
                        Shown(
                            ws = profiles.workspace(profile.id),
                            asked = wanted == null || wanted == profile.id,
                            otherName = profile.name.takeIf { profile.id != active },
                        )
                    },
            )
        }.flowOn(Dispatchers.IO)
    }
    val shown by flow.collectAsStateWithLifecycle(null)
    val it = shown
    if (it == null) {
        // The name and the way back are there while the records open.
        SettingsPage(title, back) {}
    } else {
        Column {
            it.otherName?.let { name ->
                UmNotice(stringResource(R.string.profile_shown, name), Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp))
            }
            // Nothing that was typed or opened in one profile goes along to another.
            Box(Modifier.weight(1f)) { key(it.ws.profileId) { content(it.ws, it.asked) } }
        }
    }
}
