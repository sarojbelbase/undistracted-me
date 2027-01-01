package me.undistracted.widgets.core

import androidx.compose.runtime.Composable
import java.time.ZoneId
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.store.Workspace

/** The own settings of a widget. Draws rows only: no title, no frame, no scrolling. */
fun interface WidgetPanel {
    @Composable
    fun Rows(scope: PanelScope)
}

class PanelScope(
    val ws: Workspace,
    val key: WidgetKey,
    /** `ws.settings.widget(id)`, with the defaults filled in. */
    val settings: JsonObject,
    val set: (field: String, value: JsonElement) -> Unit,
    val placed: Boolean,
    /** Writes `binding.local`, `null` removes the field. */
    val setLocal: (field: String, value: JsonElement?) -> Unit,
    /** The screen of this widget's feature in the app, on [item] when given. */
    val openFeature: (item: String?) -> Unit,
    val now: Long,
    val zone: ZoneId,
)
