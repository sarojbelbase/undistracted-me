package me.undistracted.widgets.quickaccess

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import java.time.ZoneId
import kotlin.math.floor
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import me.undistracted.data.bookmark.bookmarks
import me.undistracted.data.store.Workspace
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.model.bookmark.BOOKMARK_LIMIT
import me.undistracted.widgets.R
import me.undistracted.widgets.bookmark.Label
import me.undistracted.widgets.bookmark.Site
import me.undistracted.widgets.bookmark.SiteIcons
import me.undistracted.widgets.bookmark.SiteMark
import me.undistracted.widgets.bookmark.browse
import me.undistracted.widgets.bookmark.shortened
import me.undistracted.widgets.bookmark.siteOf
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.States
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetCard
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetSpec

// Parts by rank: the sites newest first, "n more" or the add tile, the names.

private const val FEATURE = "quickAccess"

private val CELL = 56.dp
private val TARGET = 48.dp
private val EDGE = 6.dp
private val NAME = 11.sp

@Serializable
data class SiteGrid(val sites: List<Site> = emptyList(), val total: Int = 0)

/** "Bookmarks" on the phone, in the place of Top sites: a grid of the synced `bm`. */
object QuickAccessWidget : WidgetSpec<SiteGrid> {
    override val type = "quickAccess"
    override val serializer = SiteGrid.serializer()
    override val panel = BookmarksPanel

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): SiteGrid = coroutineScope {
        val all = ws.bookmarks.now()
        val sites = all.take(BOOKMARK_LIMIT).map { bookmark ->
            async {
                val icon = if (bookmark.iconMode == "letter") "" else SiteIcons.load(ws, bookmark.url)
                siteOf(bookmark.url, bookmark.name, icon)
            }
        }.awaitAll()
        SiteGrid(sites, all.size)
    }

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.bookmarks.all.map {}

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null

    override fun samples(): Map<String, SiteGrid> {
        val sites = listOf(
            "GitHub", "Wikipedia", "Maps", "Weather", "Mail", "Recipes", "Train times", "Library", "News", "Bank",
        ).map { siteOf("https://${it.lowercase().replace(" ", "")}.example.com/", it) }
        return linkedMapOf(
            "full" to SiteGrid(sites, sites.size),
            "empty" to SiteGrid(),
            "one" to SiteGrid(sites.take(1), 1),
            "many" to SiteGrid(
                listOf(siteOf("https://example.com/long", "A very long name of a page that nobody would type")) + sites + sites.take(9),
                BOOKMARK_LIMIT,
            ),
        )
    }

    @Composable
    override fun Face(data: SiteGrid, box: FaceBox, theme: WidgetTheme) = GridFace(data, box, theme)
}

private sealed interface Cell {
    class Of(val site: Site) : Cell
    class More(val left: Int) : Cell
    data object Add : Cell
}

@Composable
private fun GridFace(data: SiteGrid, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val key = LocalWidgetKey.current
    val open = key?.let { WidgetActions.open(context, FEATURE, it) }
    val add = key?.let { WidgetActions.dialog(context, FEATURE, it) }
    if (data.sites.isEmpty()) {
        States.Empty(
            box, theme, UmIcons.Grid3x3GapFill, context.getString(R.string.w_quickaccess_empty),
            context.getString(R.string.w_quickaccess_empty_line), context.getString(R.string.w_quickaccess_add), add,
        )
        return
    }
    // The grid goes closer to the edge than words do, so that a small square holds four.
    val across = box.w - EDGE * 2
    val down = box.h - EDGE * 2
    val columns = floor(across / CELL).toInt().let { if (it < 2) floor(across / TARGET).toInt() else it }.coerceIn(0, 8)
    if (columns == 0 || down < 40.dp || columns * floor(down / TARGET).toInt().coerceAtLeast(1) < 2) {
        val said = context.getString(R.string.w_quickaccess_open)
        WidgetCard(theme, box, open, said, padded = false, alignment = Alignment.Center) {
            SiteMark(data.sites.first(), min(32.dp, min(box.w, box.h) - 8.dp), box, theme)
        }
        return
    }
    val width = across / columns
    val named = width >= 60.dp && down >= 36.dp + box.line(NAME)
    val wanted = if (named) max(TARGET, 38.dp + box.line(NAME)) else TARGET
    val height = min(wanted, down)
    val rows = box.rows(height, down).coerceIn(1, 5)
    val slots = columns * rows
    val cells: List<Cell> = when {
        data.total < slots && data.total < BOOKMARK_LIMIT -> data.sites.map { Cell.Of(it) } + Cell.Add
        data.total <= slots -> data.sites.map { Cell.Of(it) }
        else -> data.sites.take(slots - 1).map { Cell.Of(it) } + Cell.More(data.total - (slots - 1))
    }
    WidgetCard(theme, box, padded = false, alignment = Alignment.Center) {
        Column {
            for (line in cells.chunked(columns)) {
                Row {
                    for (cell in line) GridCell(cell, width, height, named, box, theme, open, add)
                    // A short last row stays under the ones above.
                    if (rows > 1 && line.size < columns) Spacer(GlanceModifier.width(width * (columns - line.size)))
                }
            }
        }
    }
}

@Composable
private fun GridCell(
    cell: Cell,
    width: Dp,
    height: Dp,
    named: Boolean,
    box: FaceBox,
    theme: WidgetTheme,
    open: Action?,
    add: Action?,
) {
    val context = LocalContext.current
    val action: Action?
    val said: String
    val name: String
    when (cell) {
        is Cell.Of -> {
            // An address too long for a widget is opened from the app.
            action = browse(cell.site.url) ?: open
            said = context.getString(R.string.w_bookmark_open, cell.site.name)
            name = cell.site.name
        }
        is Cell.More -> {
            action = open
            name = context.getString(R.string.w_quickaccess_more)
            said = context.getString(R.string.w_quickaccess_open)
        }
        Cell.Add -> {
            action = add
            said = context.getString(R.string.w_quickaccess_add)
            name = context.getString(R.string.w_quickaccess_add_short)
        }
    }
    var target = GlanceModifier.width(width).height(height)
    if (action != null) target = target.clickable(action)
    val mark = min(min(32.dp, height - 4.dp), width - 8.dp)
    val words = if (named && height >= mark + box.line(NAME)) box.shortened(name, width - 4.dp, NAME, 500) else null
    Box(target.semantics { contentDescription = said }, contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            when (cell) {
                is Cell.Of -> SiteMark(cell.site, mark, box, theme)
                is Cell.More -> Box(GlanceModifier.size(mark), contentAlignment = Alignment.Center) {
                    val text = "+${cell.left}"
                    box.shortened(text, width - 4.dp, 13.sp, 700)?.takeIf { box.line(13.sp) <= mark }
                        ?.let { Label(it, 13.sp, theme.color(Token.Ink2), FontWeight.Bold) }
                        ?: Plus(theme, mark)
                }
                Cell.Add -> Box(GlanceModifier.size(mark), contentAlignment = Alignment.Center) { Plus(theme, mark) }
            }
            if (words != null) {
                Spacer(GlanceModifier.height(2.dp))
                Label(words, NAME, theme.color(Token.Ink3), FontWeight.Medium)
            }
        }
    }
}

@Composable
private fun Plus(theme: WidgetTheme, size: Dp) = Image(
    ImageProvider(UmIcons.PlusLg),
    contentDescription = null,
    modifier = GlanceModifier.size(min(20.dp, size)),
    colorFilter = ColorFilter.tint(theme.color(Token.Accent)),
)

class QuickAccessGlance : UmGlanceWidget(QuickAccessWidget)

class QuickAccessReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = QuickAccessGlance()
}
