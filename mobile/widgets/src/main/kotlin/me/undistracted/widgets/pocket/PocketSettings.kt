package me.undistracted.widgets.pocket

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import me.undistracted.data.pocket.pocket
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SelectRow
import me.undistracted.widgets.core.SettingsWrites
import me.undistracted.widgets.core.ToggleRow
import me.undistracted.widgets.core.WidgetPanel

private const val NONE = ""

/** The choices of the whole library, `pm/`, which the app's screen writes too. */
object PocketPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val repo = remember(scope.ws) { scope.ws.pocket }
        val folders by produceState(emptyList<PocketFolder>(), repo) { repo.folders.collect { value = it } }
        val folder by produceState<JsonElement?>(null, repo) { repo.pref("defaultFolderId").collect { value = it } }
        val wrap by produceState<JsonElement?>(null, repo) { repo.pref("wrapCode").collect { value = it } }

        fun write(field: String, value: JsonElement) {
            SettingsWrites.launch { repo.setPref(field, value) }
        }

        if (folders.isNotEmpty()) {
            val picked = (folder as? JsonPrimitive)?.contentOrNull.orEmpty()
            SelectRow(
                stringResource(R.string.w_pocket_folder),
                stringResource(R.string.w_pocket_folder_hint),
                listOf(UmOption(NONE, stringResource(R.string.w_pocket_no_folder))) + folders.map { UmOption(it.id, it.name) },
                if (folders.any { it.id == picked }) picked else NONE,
            ) { write("defaultFolderId", if (it == NONE) JsonNull else JsonPrimitive(it)) }
        }
        ToggleRow(
            stringResource(R.string.w_pocket_wrap),
            stringResource(R.string.w_pocket_wrap_hint),
            (wrap as? JsonPrimitive)?.booleanOrNull == true,
        ) { write("wrapCode", JsonPrimitive(it)) }
        UmRow(stringResource(R.string.w_data_row), icon = UmIcons.Folder2, onClick = { scope.openFeature(null) })
    }
}
