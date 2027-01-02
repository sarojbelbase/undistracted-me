package me.undistracted.app.widgetplace

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.R
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmChip
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmPlus
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.umMarker
import me.undistracted.design.ui.umPress
import me.undistracted.widgets.core.FaceSize
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPicture

/** The look in use with the mode that is on the screen now, for faces drawn in the app. */
@Composable
internal fun previewLook(): Look {
    val look = UmTheme.look
    val mode = if (UmTheme.dark) "dark" else "light"
    return remember(look, mode) { look.copy(mode = mode) }
}

internal const val GRID_TAG = "widgets"

/** Faces are not drawn wider than this, and a placed one is this wide. */
private val WIDEST = 400.dp
private val PLACED = 150.dp
private val SIDE = 20.dp
private val BETWEEN = 12.dp

/**
 * The list of all widgets. [open] is the page shown beside it, [openPage] opens the page of a
 * type, on one placed widget when an id is given.
 */
@Composable
internal fun WidgetPlaceRoute(data: PlaceData, open: WidgetPageKey?, openPage: (String, Int?) -> Unit) {
    // Null until the home screen has been read, so that no wrong count is shown.
    val placed by data.placed.collectAsStateWithLifecycle(null)
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var chip by rememberSaveable { mutableStateOf(ALL) }
    val pinning = rememberPinning(data)

    Box(Modifier.fillMaxSize()) {
        WidgetPlaceList(
            PlaceState(
                placed = placed,
                searching = searching,
                query = query,
                chip = chip,
                adding = pinning.adding,
                built = data::built,
                open = open,
            ),
            act = { act ->
                when (act) {
                    is PlaceAct.Searching -> {
                        searching = act.on
                        if (!act.on) query = ""
                    }
                    is PlaceAct.Search -> query = act.query
                    is PlaceAct.Chip -> chip = act.id
                    is PlaceAct.Open -> openPage(act.type, act.appWidgetId)
                    is PlaceAct.Add -> pinning.add(act.type)
                }
            },
        )
        PinningMessages(pinning) { openPage(it.type, it.appWidgetId) }
    }
}

internal data class PlaceState(
    val placed: List<PlacedWidget>?,
    val searching: Boolean = false,
    val query: String = "",
    val chip: String = ALL,
    val adding: String? = null,
    val built: (String) -> Boolean,
    val open: WidgetPageKey? = null,
)

internal sealed interface PlaceAct {
    data class Searching(val on: Boolean) : PlaceAct
    data class Search(val query: String) : PlaceAct
    data class Chip(val id: String) : PlaceAct
    data class Open(val type: String, val appWidgetId: Int? = null) : PlaceAct
    data class Add(val type: String) : PlaceAct
}

@Composable
internal fun WidgetPlaceList(state: PlaceState, act: (PlaceAct) -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val words = remember(context) { CATALOG.associate { it.type to it.words(context) } }
    val counts = remember(state.placed) { state.placed.orEmpty().groupingBy { it.type }.eachCount() }
    val numbered = remember(state.placed) { numbers(state.placed.orEmpty()) }
    val shown = remember(words, state.query, state.chip) {
        CATALOG.filter { words.getValue(it.type).matches(state.query) && (state.chip == ALL || it.group.id == state.chip) }
    }
    val (built, coming) = remember(shown) { shown.partition { state.built(it.type) } }
    // With large type a name needs the whole width.
    val paired = LocalDensity.current.fontScale < 1.3f
    val rows = remember(built, paired) { faceRows(built, paired) }
    val look = previewLook()
    val list = rememberLazyListState()

    LazyColumn(
        modifier.fillMaxSize().testTag(GRID_TAG),
        list,
        contentPadding = PaddingValues(top = 12.dp, bottom = 96.dp),
    ) {
        item("top") { Head(state, act) }
        item("chips") { Chips(state.chip, act) }
        if (state.chip == ALL && state.query.isBlank() && !state.placed.isNullOrEmpty()) {
            item("placed") { Placed(state.placed, numbered, look, state.open, act) }
        }
        items(rows, key = { "row-${it.first().type}" }, contentType = { if (it.first().wide) "wide" else "small" }) { row ->
            Box(Modifier.fillMaxWidth().padding(start = SIDE, end = SIDE, top = 24.dp), Alignment.TopCenter) {
                Row(Modifier.widthIn(max = WIDEST).fillMaxWidth(), Arrangement.spacedBy(BETWEEN)) {
                    row.forEach { entry ->
                        FaceCell(entry, Modifier.weight(1f), look, counts[entry.type] ?: 0, state, act)
                    }
                    // A small one alone keeps its own width.
                    if (row.size == 1 && !row.first().wide && paired) Spacer(Modifier.weight(1f))
                }
            }
        }
        if (coming.isNotEmpty()) item("coming") { Coming(coming) }
        if (shown.isEmpty()) {
            item("none-found") { UmEmpty(stringResource(R.string.widgetplace_none_found), icon = UmIcons.Search) }
        }
    }
}

@Composable
private fun Head(state: PlaceState, act: (PlaceAct) -> Unit) {
    Column(Modifier.padding(start = SIDE, end = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            FlowRow(
                Modifier.weight(1f),
                Arrangement.SpaceBetween,
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(R.string.widgetplace_title), Modifier.semantics { heading() }, style = UmTheme.type.page)
                state.placed?.size?.takeIf { it > 0 }?.let {
                    Text(
                        pluralStringResource(R.plurals.widgetplace_added_n, it, it),
                        Modifier.padding(end = 4.dp),
                        style = UmTheme.type.small,
                    )
                }
            }
            UmIconButton(
                if (state.searching) UmIcons.XLg else UmIcons.Search,
                stringResource(if (state.searching) R.string.widgetplace_search_close else R.string.widgetplace_search),
                { act(PlaceAct.Searching(!state.searching)) },
            )
        }
        if (state.searching) {
            val focus = remember { FocusRequester() }
            LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
            UmSearchField(
                state.query,
                { act(PlaceAct.Search(it)) },
                Modifier.padding(top = 8.dp, end = 12.dp).focusRequester(focus),
                label = stringResource(R.string.widgetplace_search),
            )
        }
    }
}

@Composable
private fun Chips(chip: String, act: (PlaceAct) -> Unit) {
    val all = listOf(ALL to stringResource(R.string.widgetplace_all)) +
        Group.entries.map { it.id to stringResource(it.label) }
    LazyRow(
        Modifier.padding(top = 12.dp),
        contentPadding = PaddingValues(horizontal = SIDE),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        items(all, key = { it.first }) { (id, label) ->
            UmChip(label, selected = chip == id, onClick = { act(PlaceAct.Chip(id)) })
        }
    }
}

/** The widgets on the home screen, side by side, with their own data. */
@Composable
private fun Placed(
    placed: List<PlacedWidget>,
    numbered: Map<Int, Int>,
    look: Look,
    open: WidgetPageKey?,
    act: (PlaceAct) -> Unit,
) {
    Column(Modifier.padding(top = 24.dp), Arrangement.spacedBy(12.dp)) {
        Text(
            stringResource(R.string.widgetplace_placed),
            Modifier.padding(horizontal = SIDE).semantics { heading() },
            style = UmTheme.type.sheet,
        )
        LazyRow(contentPadding = PaddingValues(horizontal = SIDE), horizontalArrangement = Arrangement.spacedBy(BETWEEN)) {
            items(placed, key = { it.appWidgetId }) { widget ->
                val entry = entryOf(widget.type) ?: return@items
                val title = stringResource(entry.title)
                // A number when nothing else tells two of a kind apart.
                val detail = listOfNotNull(widget.detail, numbered[widget.appWidgetId]?.toString()).joinToString(" ")
                val key = remember(widget.profileId, widget.instanceId, widget.type) {
                    WidgetKey(widget.type, widget.profileId, widget.instanceId, JsonObject(emptyMap()))
                }
                Column(Modifier.width(PLACED)) {
                    val said = if (detail.isEmpty()) title else "$title, $detail"
                    Box(Modifier.size(PLACED).umPress(said) { act(PlaceAct.Open(widget.type, widget.appWidgetId)) }) {
                        WidgetPicture(widget.type, look, FaceSize.Small, Modifier.fillMaxSize(), key, entry.icon)
                    }
                    Name(title, UmTheme.type.row, open?.appWidgetId == widget.appWidgetId, Modifier.padding(top = 6.dp))
                    if (detail.isNotEmpty()) {
                        Text(detail, style = UmTheme.type.small, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

/** A name, on a marker stroke when its page is beside the list. */
@Composable
private fun Name(text: String, style: TextStyle, picked: Boolean, modifier: Modifier = Modifier) {
    val colors = UmTheme.colors
    Box(modifier) {
        Text(
            text,
            if (picked) Modifier.umMarker(text, colors.pick).padding(horizontal = 6.dp) else Modifier,
            style = if (picked) style.copy(color = colors.onPick) else style,
        )
    }
}

/** One widget: its face is the sheet that opens its page, the plus adds it. */
@Composable
private fun FaceCell(
    entry: CatalogEntry,
    modifier: Modifier,
    look: Look,
    count: Int,
    state: PlaceState,
    act: (PlaceAct) -> Unit,
) {
    val title = stringResource(entry.title)
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Column(if (entry.wide) Modifier.fillMaxWidth() else Modifier.widthIn(max = 180.dp).fillMaxWidth()) {
            Box(Modifier.fillMaxWidth().aspectRatio(entry.face.ratio).umPress(title) { act(PlaceAct.Open(entry.type)) }) {
                WidgetPicture(entry.type, look, entry.face, Modifier.fillMaxSize(), icon = entry.icon)
            }
            Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) { Name(title, UmTheme.type.sheet, state.open?.type == entry.type) }
                val adding = state.adding == entry.type
                UmPlus(
                    { act(PlaceAct.Add(entry.type)) },
                    if (adding) {
                        stringResource(R.string.widgetplace_adding)
                    } else {
                        stringResource(R.string.widgetplace_add_named, title)
                    },
                    Modifier.alpha(if (adding) 0.4f else 1f),
                    count = count,
                )
            }
        }
    }
}

/** The widgets that are not built yet, in one quiet line. */
@Composable
private fun Coming(coming: List<CatalogEntry>) {
    val names = coming.map { stringResource(it.title) }.joinToString(", ")
    Column(Modifier.padding(start = SIDE, end = SIDE, top = 32.dp)) {
        Text(pluralStringResource(R.plurals.widgetplace_more, coming.size, coming.size), style = UmTheme.type.read)
        Text(names, style = UmTheme.type.small)
    }
}
