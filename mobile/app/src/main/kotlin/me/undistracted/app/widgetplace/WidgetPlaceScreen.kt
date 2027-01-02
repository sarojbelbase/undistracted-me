package me.undistracted.app.widgetplace

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import me.undistracted.app.R
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmChip
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSearchField
import me.undistracted.widgets.core.WidgetPreviewBox

/** The look in use with the mode that is on the screen now, for faces drawn in the app. */
@Composable
internal fun previewLook(): Look {
    val look = UmTheme.look
    val mode = if (UmTheme.dark) "dark" else "light"
    return remember(look, mode) { look.copy(mode = mode) }
}

/** The narrowest a card gets: two fit on the smallest phone. */
private val CARD = 136.dp

internal const val GRID_TAG = "widgets"

/**
 * The list of all widgets. [open] is the page shown beside it, [openPage] opens the page of a
 * type, on one placed widget when an id is given.
 */
@Composable
internal fun WidgetPlaceRoute(data: PlaceData, open: WidgetPageKey?, openPage: (String, Int?) -> Unit) {
    // Null until the home screen has been read, so that no wrong count is shown.
    val placed by data.placed.collectAsStateWithLifecycle(null)
    var query by rememberSaveable { mutableStateOf("") }
    var chip by rememberSaveable { mutableStateOf(ALL) }
    val pinning = rememberPinning(data)
    val signedIn by produceState(true, data) { value = data.signedIn() }

    Box(Modifier.fillMaxSize()) {
        WidgetPlaceList(
            PlaceState(
                placed = placed,
                query = query,
                chip = chip,
                adding = pinning.adding,
                built = data::built,
                signedIn = signedIn,
                open = open,
            ),
            act = { act ->
                when (act) {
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
    val query: String = "",
    val chip: String = ALL,
    val adding: String? = null,
    val built: (String) -> Boolean,
    val signedIn: Boolean = true,
    val open: WidgetPageKey? = null,
)

internal sealed interface PlaceAct {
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
    val searching = state.query.isNotBlank()
    // The cards of each group that has any.
    val shown = remember(words, state.query, state.chip, counts) {
        CATALOG.filter {
            words.getValue(it.type).matches(state.query) && when (state.chip) {
                ALL -> true
                ADDED -> it.type in counts
                else -> it.group.id == state.chip
            }
        }.groupBy { it.group }.toSortedMap()
    }
    val grid = rememberLazyGridState()

    LazyVerticalGrid(
        GridCells.Adaptive(CARD),
        modifier.fillMaxSize().testTag(GRID_TAG),
        grid,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // The gaps are given by each item, so that the rows of placed widgets can touch.
        full("top", gap = 0.dp) {
            Column {
                Text(
                    stringResource(R.string.widgetplace_title),
                    Modifier.semantics { heading() },
                    style = UmTheme.type.heading.copy(fontSize = 22.sp),
                )
                Text(countLine(state.placed?.size), style = UmTheme.type.caption.copy(color = UmTheme.colors.ink4))
            }
        }
        full("search") {
            UmSearchField(
                state.query,
                { act(PlaceAct.Search(it)) },
                label = stringResource(R.string.widgetplace_search),
            )
        }
        full("chips") { Chips(state.chip, state.placed?.size ?: 0, act) }

        if (state.chip == ALL && !searching && !state.placed.isNullOrEmpty()) {
            full("placed") { SectionTitle(stringResource(R.string.widgetplace_placed), Modifier.padding(bottom = 8.dp)) }
            itemsIndexed(
                state.placed,
                key = { _, widget -> "placed-${widget.appWidgetId}" },
                span = { _, _ -> GridItemSpan(maxLineSpan) },
                contentType = { _, _ -> "placed-row" },
            ) { i, widget -> PlacedRow(widget, numbered[widget.appWidgetId], i, state.open, act) }
        }
        when {
            shown.isNotEmpty() -> shown.forEach { (group, cards) ->
                full("group-${group.id}") { SectionTitle(stringResource(group.label)) }
                items(cards, key = { it.type }) { entry ->
                    WidgetCell(
                        entry,
                        Modifier.padding(top = GAP),
                        count = counts[entry.type] ?: 0,
                        built = state.built(entry.type),
                        adding = state.adding == entry.type,
                        needs = entry.needs?.takeIf { state.built(entry.type) && !state.signedIn },
                        selected = state.open?.type == entry.type,
                        act = act,
                    )
                }
            }
            state.chip == ADDED && !searching && state.placed != null -> full("none-added") {
                UmEmpty(
                    stringResource(R.string.widgetplace_added_none),
                    text = stringResource(R.string.widgetplace_added_none_text),
                    icon = UmIcons.GridFill,
                ) {
                    UmButton(stringResource(R.string.widgetplace_see_all), { act(PlaceAct.Chip(ALL)) }, kind = UmButtonKind.Soft)
                }
            }
            searching -> full("none-found") {
                UmEmpty(
                    stringResource(R.string.widgetplace_none_found),
                    text = stringResource(R.string.widgetplace_none_found_text),
                    icon = UmIcons.Search,
                )
            }
        }
    }
}

private fun LazyGridScope.full(key: String, gap: Dp = GAP, content: @Composable () -> Unit) =
    item(key = key, span = { GridItemSpan(maxLineSpan) }, contentType = key) {
        Box(Modifier.padding(top = gap)) { content() }
    }

private val GAP = 16.dp

@Composable
private fun countLine(count: Int?): String = when (count) {
    // Room for the line, so nothing moves when it is there.
    null -> " "
    0 -> stringResource(R.string.widgetplace_count_none)
    else -> pluralStringResource(R.plurals.widgetplace_count, count, count)
}

@Composable
private fun Chips(chip: String, placed: Int, act: (PlaceAct) -> Unit) {
    val added = if (placed == 0) {
        stringResource(R.string.widgetplace_added)
    } else {
        stringResource(R.string.widgetplace_added_count, placed)
    }
    val all = listOf(ALL to stringResource(R.string.widgetplace_all), ADDED to added) +
        Group.entries.map { it.id to stringResource(it.label) }
    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        items(all, key = { it.first }) { (id, label) ->
            UmChip(label, selected = chip == id, onClick = { act(PlaceAct.Chip(id)) })
        }
    }
}

@Composable
private fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier.padding(top = 4.dp).semantics { heading() },
        style = UmTheme.type.subBold.copy(color = UmTheme.colors.ink2),
    )
}

/** Rows and ruled lines, as the list of Records is. */
@Composable
private fun PlacedRow(widget: PlacedWidget, number: Int?, i: Int, open: WidgetPageKey?, act: (PlaceAct) -> Unit) {
    val entry = entryOf(widget.type) ?: return
    val title = stringResource(entry.title)
    Column {
        UmRow(
            number?.let { stringResource(R.string.widgetplace_which_name, title, "$it") } ?: title,
            description = widget.detail,
            icon = entry.icon,
            selected = open?.appWidgetId == widget.appWidgetId,
            onClick = { act(PlaceAct.Open(widget.type, widget.appWidgetId)) },
        ) { Chevron() }
        UmDivider(seed = "placed-$i")
    }
}

@Composable
internal fun Chevron() {
    Image(
        painterResource(UmIcons.ChevronRight), null, Modifier.size(14.dp),
        colorFilter = ColorFilter.tint(UmTheme.colors.ink5),
    )
}

/** One widget: its face, name and line open its page, the button below adds it. */
@Composable
private fun WidgetCell(
    entry: CatalogEntry,
    modifier: Modifier,
    count: Int,
    built: Boolean,
    adding: Boolean,
    needs: Int?,
    selected: Boolean,
    act: (PlaceAct) -> Unit,
) {
    val title = stringResource(entry.title)
    val colors = UmTheme.colors
    BoxWithConstraints(modifier) {
        // A narrow card needs one line more, and the buttons of two cards side by side stay level.
        val lines = if (maxWidth < 160.dp) 3 else 2
        Column {
            var card = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable(role = Role.Button) { act(PlaceAct.Open(entry.type)) }
            if (selected) card = card.background(colors.pick.copy(alpha = 0.14f))
            Column(card.padding(bottom = 4.dp), Arrangement.spacedBy(4.dp)) {
                val face = Modifier.fillMaxWidth().aspectRatio(1.25f)
                if (built) {
                    WidgetPreviewBox(entry.type, previewLook(), face, icon = entry.icon)
                } else {
                    Plate(entry.icon, face)
                }
                // With large type the count goes under the name, so no word is broken for it.
                FlowRow(
                    Modifier.padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(title, style = UmTheme.type.rowTitle.copy(fontSize = 13.sp))
                    if (count > 0) CountBadge(count)
                }
                Text(
                    stringResource(entry.line),
                    style = UmTheme.type.caption.copy(color = colors.ink4),
                    minLines = lines,
                )
                needs?.let { Text(stringResource(it), style = UmTheme.type.caption.copy(color = colors.ink3)) }
            }
            if (built) {
                val named = stringResource(R.string.widgetplace_add_named, title)
                UmButton(
                    stringResource(if (adding) R.string.widgetplace_adding else R.string.widgetplace_add),
                    { act(PlaceAct.Add(entry.type)) },
                    Modifier.semantics { if (!adding) contentDescription = named },
                    kind = UmButtonKind.Soft,
                    size = UmButtonSize.Sm,
                    icon = UmIcons.PlusLg.takeUnless { adding },
                    enabled = !adding,
                )
            } else {
                Box(Modifier.heightIn(min = 48.dp), Alignment.CenterStart) {
                    Text(
                        stringResource(R.string.widgetplace_soon),
                        style = UmTheme.type.label.copy(color = colors.ink5),
                    )
                }
            }
        }
    }
}

@Composable
private fun CountBadge(count: Int) {
    val colors = UmTheme.colors
    val words = stringResource(R.string.widgetplace_count_badge, count)
    Box(
        Modifier
            .widthIn(min = 18.dp)
            .background(colors.pick, CircleShape)
            .padding(horizontal = 5.dp, vertical = 1.dp)
            .semantics { contentDescription = words },
        Alignment.Center,
    ) {
        Text(
            count.toString(),
            style = UmTheme.type.micro.copy(color = colors.onPick, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center),
        )
    }
}

/** A plain card with the icon of a widget that has no face yet. */
@Composable
internal fun Plate(icon: Int, modifier: Modifier = Modifier) {
    val colors = UmTheme.colors
    val shape = RoundedCornerShape(16.dp)
    // Flat and quiet, so it does not pass for a face.
    Box(modifier.background(colors.surface, shape).border(1.dp, colors.divider, shape), Alignment.Center) {
        Box(Modifier.size(44.dp).background(colors.accent.copy(alpha = 0.12f), CircleShape), Alignment.Center) {
            Image(painterResource(icon), null, Modifier.size(22.dp), colorFilter = ColorFilter.tint(colors.accent))
        }
    }
}
