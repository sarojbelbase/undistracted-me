package me.undistracted.widgets.bookmark

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.model.bookmark.getHostname
import me.undistracted.model.bookmark.shorthandFromUrl
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalAppWidgetId
import me.undistracted.widgets.core.Shape
import me.undistracted.widgets.core.States
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

/** [site] is `null` until a link is set. */
@Serializable
data class OneSite(val site: Site? = null)

private fun JsonObject.text(field: String) = (this[field] as? JsonPrimitive)?.content.orEmpty()

/** One link of its own: `url`, `name` and `iconMode` of the instance. */
object BookmarkWidget : WidgetSpec<OneSite> {
    override val type = "bookmark"
    override val serializer = OneSite.serializer()
    override val panel = BookmarkPanel

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): OneSite {
        val settings = ws.settings.widget(key.instanceId).first()
        val url = settings.text("url")
        if (url.isEmpty() || url == "https://") return OneSite()
        val name = settings.text("name").ifBlank { shorthandFromUrl(url) }
        val icon = if (settings.text("iconMode") == "letter") "" else SiteIcons.load(ws, url)
        return OneSite(siteOf(url, name, icon))
    }

    // Its settings are watched already.
    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = flowOf(Unit)

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null

    override suspend fun summary(ws: Workspace, instanceId: String): String? =
        ws.settings.widget(instanceId).first().text("url").takeIf { it.isNotEmpty() }?.let { getHostname(it) }

    override fun samples(): Map<String, OneSite> = linkedMapOf(
        "full" to OneSite(siteOf("https://github.com/", "GitHub")),
        "empty" to OneSite(),
        "long" to OneSite(siteOf("https://example.com/a", "A very long name of a page that nobody would ever type in full")),
        "devanagari" to OneSite(siteOf("https://example.org/", "पत्रिका")),
    )

    @Composable
    override fun Face(data: OneSite, box: FaceBox, theme: WidgetTheme) = BookmarkFace(data, box, theme)
}

@Composable
private fun BookmarkFace(data: OneSite, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val settings = LocalAppWidgetId.current?.let { WidgetActions.configure(context, it) }
    val tiny = box.h < 56.dp || box.w < 72.dp
    val site = data.site
    if (site == null) {
        if (tiny) {
            WidgetCard(theme, box, settings, context.getString(R.string.w_bookmark_add), alignment = Alignment.Center) {
                Image(
                    ImageProvider(UmIcons.PlusLg),
                    contentDescription = null,
                    modifier = GlanceModifier.size(20.dp),
                    colorFilter = ColorFilter.tint(theme.color(Token.Ink3)),
                )
            }
        } else {
            States.Empty(
                box, theme, UmIcons.BookmarkStarFill, context.getString(R.string.w_bookmark_add),
                context.getString(R.string.w_bookmark_empty_line), context.getString(R.string.w_bookmark_add_short), settings,
            )
        }
        return
    }
    // An address too long for a widget is opened from the settings.
    val open = browse(site.url) ?: settings
    val said = context.getString(R.string.w_bookmark_open, site.name)
    WidgetCard(theme, box, open, said, alignment = Alignment.Center) {
        val color = theme.color(Token.Ink1)
        if (box.shape == Shape.Strip && !tiny) {
            val mark = min(32.dp, box.innerHeight)
            val name = box.shortened(site.name, box.innerWidth - mark - 10.dp, 14.sp, 700)
                ?.takeIf { box.line(14.sp) <= box.innerHeight }
            Row(verticalAlignment = Alignment.CenterVertically) {
                SiteMark(site, mark, box, theme)
                if (name != null) {
                    Spacer(GlanceModifier.width(10.dp))
                    Label(name, 14.sp, color, FontWeight.Bold)
                }
            }
        } else {
            val large = box.w >= 160.dp && box.h >= 160.dp
            val mark = min(min(if (large) 56.dp else 36.dp, box.innerHeight), box.innerWidth)
            val size = if (large) 15.sp else 12.sp
            val name = box.shortened(site.name, box.innerWidth, size, 700)
                ?.takeIf { !tiny && box.innerHeight >= mark + 6.dp + box.line(size) }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                SiteMark(site, mark, box, theme)
                if (name != null) {
                    Spacer(GlanceModifier.height(6.dp))
                    Label(name, size, color, FontWeight.Bold)
                }
            }
        }
    }
}

class BookmarkGlance : UmGlanceWidget(BookmarkWidget)

class BookmarkReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = BookmarkGlance()
}
