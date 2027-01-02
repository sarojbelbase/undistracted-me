package me.undistracted.widgets.bookmark

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.model.bookmark.linkFrom
import me.undistracted.model.bookmark.shorthandFromUrl
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.SettingsWrites
import me.undistracted.widgets.core.WidgetPanel

/** "https://github.com/" reads as "github.com", when that is still the same link. */
private fun shortLink(url: String): String {
    val short = url.removePrefix("https://").replace(Regex("^([^/]+)/$"), "$1")
    return if (linkFrom(short) == linkFrom(url)) short else url
}

/** Link, name and icon. As in the extension, saving also adds it to the shared bookmarks. */
object BookmarkPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        fun stored(field: String) = (scope.settings[field] as? JsonPrimitive)?.content.orEmpty()
        val url = stored("url")
        val saved = stored("name")
        val mode = stored("iconMode").ifEmpty { "favicon" }
        var link by rememberSaveable(url) { mutableStateOf(shortLink(url)) }
        var name by rememberSaveable(saved) { mutableStateOf(saved) }

        val made = linkFrom(link)
        val suggested = if (made.isEmpty()) "" else shorthandFromUrl(made)
        val title = name.trim().ifEmpty { suggested }
        val changed = made != linkFrom(url) || title != saved

        fun keep(iconMode: String) {
            if (made.isEmpty()) return
            if (made != url) scope.set("url", JsonPrimitive(made))
            if (title != saved) scope.set("name", JsonPrimitive(title))
            val ws = scope.ws
            val at = scope.now
            SettingsWrites.launch { ws.bookmarks.add(made, title, iconMode, at) }
        }

        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
            UmField(
                link,
                { link = it },
                stringResource(R.string.w_bookmark_link),
                placeholder = stringResource(R.string.w_bookmark_link_placeholder),
                error = stringResource(R.string.w_bookmark_link_invalid)
                    .takeIf { made.isEmpty() && link.trim().length > 3 },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next),
            )
            UmField(
                name,
                { name = it },
                stringResource(R.string.w_bookmark_name_label),
                placeholder = suggested.ifEmpty { stringResource(R.string.w_bookmark_name_placeholder) },
            )
            SegmentedRow(
                stringResource(R.string.w_bookmark_icon),
                null,
                listOf(
                    UmOption("favicon", stringResource(R.string.w_bookmark_favicon)),
                    UmOption("letter", stringResource(R.string.w_bookmark_letter)),
                ),
                mode,
            ) { scope.set("iconMode", JsonPrimitive(it)) }
            UmButton(
                stringResource(if (url.isEmpty()) R.string.w_bookmark_add_button else R.string.w_bookmark_save),
                { keep(mode) },
                Modifier.fillMaxWidth(),
                kind = UmButtonKind.Primary,
                enabled = made.isNotEmpty() && changed,
            )
        }
    }
}
