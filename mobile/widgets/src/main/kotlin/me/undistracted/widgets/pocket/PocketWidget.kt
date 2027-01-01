package me.undistracted.widgets.pocket

import androidx.compose.runtime.Composable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.pocket.hostFromUrl
import me.undistracted.model.pocket.isSingleHttpUrl
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WIDGET_TEXT
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** One save. [url] is set for a link that may be opened in a browser. */
@Serializable
data class PocketRow(val id: String, val kind: String, val text: String, val host: String = "", val url: String? = null)

@Serializable
data class PocketData(val total: Int = 0, val rows: List<PocketRow> = emptyList(), val hidden: Boolean = false)

object PocketWidget : WidgetSpec<PocketData> {
    override val type = "pocket"
    override val panel = PocketPanel
    override val serializer = PocketData.serializer()

    override val hideLabel = R.string.w_pocket_hide

    // One library for every widget: the instance does not pick records.
    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): PocketData {
        val items = ws.pocket.liveNow().sortedByDescending { it.updatedAt }
        // A phone that hides text is sent none.
        if (key.local["hide"] == JsonPrimitive(true)) return PocketData(items.size, hidden = true)
        return PocketData(
            total = items.size,
            rows = items.take(WIDGET_ROWS).map { item ->
                val link = item.kind == "link"
                // A cut address would be another one: a very long link opens in the app.
                val url = item.text.takeIf { link && it.length <= WIDGET_TEXT && isSingleHttpUrl(it) }
                PocketRow(
                    id = item.id,
                    kind = item.kind,
                    text = (if (link) item.title.ifEmpty { item.host.ifEmpty { item.text } } else item.text).take(WIDGET_TEXT),
                    host = item.host.ifEmpty { url?.let(::hostFromUrl).orEmpty() },
                    url = url,
                )
            },
        )
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.pocket.liveItems.map {}

    /** Nothing on the face depends on the time. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null

    override fun samples(): Map<String, PocketData> {
        val rows = listOf(
            PocketRow("p0", "link", "MDN Web Docs", "developer.mozilla.org", "https://developer.mozilla.org"),
            PocketRow("p1", "sentence", "Make distractions one tap further away.", "example.com"),
            PocketRow("p2", "code", "const focus = () => undistract();"),
            PocketRow("p3", "paragraph", "किराना सूची: दाल, चामल, तेल, नुन र तरकारी। बजार शनिबार बिहान खुल्छ।"),
            PocketRow("p4", "link", "https://example.com/a/very/long/address/that/has/no/title/at/all", "example.com"),
            PocketRow("p5", "sentence", "Call the studio about the invoice."),
            PocketRow("p6", "sentence", "Book the train for Friday."),
            PocketRow("p7", "link", "Kotlin coroutines guide", "kotlinlang.org", "https://kotlinlang.org/docs"),
        )
        return linkedMapOf("full" to PocketData(24, rows), "empty" to PocketData())
    }

    @Composable
    override fun Face(data: PocketData, box: FaceBox, theme: WidgetTheme) = PocketFace(data, box, theme)
}

class PocketGlance : UmGlanceWidget(PocketWidget)

class PocketReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = PocketGlance()
}
