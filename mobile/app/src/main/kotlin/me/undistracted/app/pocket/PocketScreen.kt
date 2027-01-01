package me.undistracted.app.pocket

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSearchField
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.model.pocket.KINDS
import me.undistracted.model.pocket.PocketItem
import me.undistracted.model.pocket.detectLanguage
import me.undistracted.model.pocket.groupByPage
import me.undistracted.model.pocket.groupBySite
import me.undistracted.model.pocket.hostFromUrl
import me.undistracted.model.pocket.middleEllipsis
import me.undistracted.model.pocket.timeBucket
import me.undistracted.design.R as DesignR

private val SIDE = 16.dp

/** From this width the controls have their own column beside the list. */
private val TWO_COLUMNS = 600.dp

private val OLD_DAY = DateTimeFormatter.ofPattern("MMM d, uuuu", Locale.ENGLISH)
private val DAY = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH)

internal fun kindIcon(kind: String): Int = when (kind) {
    "link" -> UmIcons.Link45deg
    "code" -> UmIcons.CodeSlash
    "paragraph" -> UmIcons.TextLeft
    else -> UmIcons.Quote
}

@Composable
internal fun PocketScreen(state: PocketState, act: (PocketAct) -> Unit) {
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().padding(top = 12.dp)) {
            Box(Modifier.padding(horizontal = SIDE)) { Header(state, act) }
            state.message?.let { Said(it, act) }
            if (!state.loading) Body(state, act)
        }
        state.gone?.let { gone ->
            val words = when {
                gone is Gone.Folder -> R.string.pocket_folder_deleted
                gone is Gone.Items && gone.all -> R.string.pocket_cleared
                else -> R.string.pocket_deleted
            }
            UmUndoBar(
                stringResource(words),
                { act(PocketAct.Undo) },
                { act(PocketAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = gone.n,
            )
        }
    }
}

@Composable
private fun Said(message: Message, act: (PocketAct) -> Unit) {
    val added = message.added
    val words = if (added != null) {
        androidx.compose.ui.res.pluralStringResource(R.plurals.pocket_imported, added, added)
    } else {
        stringResource(message.words)
    }
    UmNotice(words, Modifier.padding(start = SIDE, end = SIDE, bottom = 8.dp)) {
        UmButton(stringResource(R.string.pocket_ok), { act(PocketAct.Said) }, size = UmButtonSize.Sm)
    }
}

@Composable
private fun Header(state: PocketState, act: (PocketAct) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), { act(PocketAct.Back) })
        Text(
            stringResource(R.string.pocket_title),
            UmTheme.type.heading.copy(fontSize = 22.sp),
            Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
        )
        if (!state.loading) {
            UmIconButton(R.drawable.ic_gear_fill, stringResource(R.string.pocket_settings), { act(PocketAct.OpenSettings) })
            UmIconButton(UmIcons.PlusLg, stringResource(R.string.pocket_add), { act(PocketAct.Add) }, accent = true)
        }
    }
}

@Composable
private fun Body(state: PocketState, act: (PocketAct) -> Unit) {
    // Open rows and closed sites stay so while the page is.
    var open by rememberSaveable { mutableStateOf(listOf<String>()) }
    var closed by rememberSaveable { mutableStateOf(listOf<String>()) }
    val list: LazyListScope.() -> Unit = {
        entries(
            state, act, open, closed,
            toggle = { open = if (it in open) open - it else open + it },
            fold = { closed = if (it in closed) closed - it else closed + it },
        )
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (state.items.isEmpty() && state.folders.isEmpty()) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = SIDE),
                Arrangement.Center,
                Alignment.CenterHorizontally,
            ) {
                UmEmpty(
                    stringResource(R.string.pocket_empty),
                    text = stringResource(R.string.pocket_empty_text),
                    icon = UmIcons.PocketIcon,
                ) {
                    UmButton(stringResource(R.string.pocket_add), { act(PocketAct.Add) }, kind = UmButtonKind.Primary, size = UmButtonSize.Sm)
                }
            }
        } else if (maxWidth >= TWO_COLUMNS) {
            Row(Modifier.fillMaxSize()) {
                Column(
                    Modifier.weight(0.8f).verticalScroll(rememberScrollState()).padding(start = SIDE, end = SIDE / 2, bottom = 80.dp),
                ) {
                    Controls(state, act)
                }
                LazyColumn(Modifier.weight(1.2f).fillMaxSize(), contentPadding = PaddingValues(start = SIDE / 2, end = SIDE), content = list)
            }
        } else {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = SIDE)) {
                item { Controls(state, act) }
                list()
            }
        }
    }
}

@Composable
private fun Controls(state: PocketState, act: (PocketAct) -> Unit) {
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        UmSearchField(state.query, { act(PocketAct.Query(it)) }, label = stringResource(R.string.pocket_search))
        val kinds = listOf(
            "link" to R.string.pocket_links,
            "sentence" to R.string.pocket_sentences,
            "paragraph" to R.string.pocket_paragraphs,
            "code" to R.string.pocket_code,
        )
        val counts = remember(state.items) { state.items.groupingBy { it.kind }.eachCount() }

        @Composable
        fun with(name: String, count: Int) = stringResource(R.string.pocket_with_count, name, count)
        val options = buildList {
            add(UmOption(ALL, with(stringResource(R.string.pocket_all), state.items.size)))
            for (kind in KINDS) {
                add(UmOption(KIND + kind, with(stringResource(kinds.first { it.first == kind }.second), counts[kind] ?: 0)))
            }
            for (folder in state.folders) {
                add(UmOption(IN_FOLDER + folder.id, with(folder.name, state.items.count { folder.id in it.folderIds })))
            }
        }
        val filter = if (state.filter.startsWith(IN_FOLDER) && state.folder == null) ALL else state.filter
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            UmSelect(options, filter, { act(PocketAct.Filter(it)) }, stringResource(R.string.pocket_filter), Modifier.weight(1f))
            UmIconButton(UmIcons.Folder2, stringResource(R.string.pocket_folder_new), { act(PocketAct.NewFolder) })
        }
        state.folder?.let { folder ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(folder.name, UmTheme.type.rowTitle, Modifier.weight(1f))
                UmIconButton(UmIcons.PencilFill, stringResource(R.string.pocket_folder_edit), { act(PocketAct.EditFolder(folder.id)) })
                UmIconButton(
                    UmIcons.Trash3Fill,
                    stringResource(R.string.pocket_folder_delete),
                    { act(PocketAct.DeleteFolder(folder.id)) },
                    danger = true,
                )
            }
        }
        val group = stringResource(R.string.pocket_group)
        UmSegmented(
            listOf(
                UmOption("date", stringResource(R.string.pocket_by_date)),
                UmOption("website", stringResource(R.string.pocket_by_site)),
            ),
            state.groupBy,
            { act(PocketAct.GroupBy(it)) },
            group,
        )
    }
}

private fun LazyListScope.entries(
    state: PocketState,
    act: (PocketAct) -> Unit,
    open: List<String>,
    closed: List<String>,
    toggle: (String) -> Unit,
    fold: (String) -> Unit,
) {
    fun rows(items: List<PocketItem>, site: Boolean) = items(items, key = { it.id }) {
        Entry(it, state, act, it.id in open, site) { toggle(it.id) }
    }
    val shown = state.shown
    if (shown.isEmpty()) {
        item { Nothing(state, act) }
    } else if (state.query.isNotBlank()) {
        rows(shown, false)
    } else if (state.groupBy == "website") {
        for (group in groupBySite(shown)) {
            val folded = group.host in closed
            item(key = "site ${group.host}") {
                GroupName(
                    group.host.ifEmpty { stringResource(R.string.pocket_no_site) },
                    group.items.size.toString(),
                ) { fold(group.host) }
            }
            if (folded) continue
            val pages = groupByPage(group.items)
            if (!pages.multiPage) {
                rows(group.items, true)
            } else {
                for (page in pages.pages) {
                    item(key = "page ${page.pageUrl}") { PageName(page.title.ifEmpty { middleEllipsis(page.pageUrl) }) { act(PocketAct.Open(page.pageUrl)) } }
                    rows(page.items, true)
                }
                rows(pages.ungrouped, true)
            }
        }
    } else {
        val buckets = shown.groupBy { timeBucket(it.updatedAt, state.now, state.zone) }
        for ((bucket, words) in listOf(
            "today" to R.string.pocket_today,
            "yesterday" to R.string.pocket_yesterday,
            "week" to R.string.pocket_week,
            "earlier" to R.string.pocket_earlier,
        )) {
            val group = buckets[bucket] ?: continue
            item(key = "time $bucket") { GroupName(stringResource(words)) }
            rows(group, false)
        }
    }
    // Room for the undo bar under the last row.
    item { Spacer(Modifier.height(88.dp)) }
}

@Composable
private fun GroupName(name: String, count: String? = null, onClick: (() -> Unit)? = null) {
    val row = Modifier.fillMaxWidth()
    Column(if (onClick == null) row else row.clickable(onClick = onClick)) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = if (onClick == null) 0.dp else 48.dp)
                .padding(top = 16.dp, bottom = 4.dp)
                .semantics(mergeDescendants = true) { heading() },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(name, UmTheme.type.label, Modifier.weight(1f))
            count?.let { Text(it, UmTheme.type.rowMeta) }
        }
        UmDivider(seed = "pocket $name")
    }
}

@Composable
private fun PageName(title: String, openPage: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(title, UmTheme.type.rowMeta, Modifier.weight(1f), maxLines = 1)
        UmButton(stringResource(R.string.pocket_open_page), openPage, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
    }
}

@Composable
private fun Nothing(state: PocketState, act: (PocketAct) -> Unit) {
    when {
        state.query.isNotBlank() -> UmEmpty(
            stringResource(R.string.pocket_search_none_title),
            text = stringResource(R.string.pocket_search_none),
        ) {
            UmButton(stringResource(R.string.pocket_search_clear), { act(PocketAct.Query("")) }, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
        }
        state.folder != null -> UmEmpty(
            stringResource(R.string.pocket_empty_folder),
            text = stringResource(R.string.pocket_empty_folder_text),
            icon = UmIcons.Folder2,
        )
        state.items.isEmpty() -> UmEmpty(
            stringResource(R.string.pocket_empty),
            text = stringResource(R.string.pocket_empty_text),
            icon = UmIcons.PocketIcon,
        )
        else -> UmEmpty(stringResource(R.string.pocket_empty_kind), icon = UmIcons.PocketIcon)
    }
}

@Composable
internal fun age(at: Long, state: PocketState): String {
    val minutes = (state.now - at) / 60_000
    return when {
        minutes < 1 -> stringResource(R.string.pocket_age_now)
        minutes < 60 -> stringResource(R.string.pocket_age_minutes, minutes.toInt())
        minutes < 24 * 60 -> stringResource(R.string.pocket_age_hours, (minutes / 60).toInt())
        minutes < 7 * 24 * 60 -> stringResource(R.string.pocket_age_days, (minutes / (24 * 60)).toInt())
        else -> {
            val date = Instant.ofEpochMilli(at).atZone(state.zone)
            val year = Instant.ofEpochMilli(state.now).atZone(state.zone).year
            date.format(if (date.year == year) DAY else OLD_DAY)
        }
    }
}

private class MenuLine(val name: String, val icon: Int, val danger: Boolean = false, val run: () -> Unit)

/**
 * A tap opens a link, or shows all of a text. A hold and the button on the right open the same
 * options.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Entry(item: PocketItem, state: PocketState, act: (PocketAct) -> Unit, open: Boolean, inSite: Boolean, toggle: () -> Unit) {
    val colors = UmTheme.colors
    var menu by remember { mutableStateOf(false) }
    val link = item.kind == "link"
    val title = if (link) item.title.ifEmpty { item.host.ifEmpty { item.text } } else item.text
    val host = item.host.ifEmpty { if (link) hostFromUrl(item.text) else "" }
    val page = if (link) item.text else item.sourceUrl
    val canOpen = isWebLink(page)

    val copy = stringResource(if (link) R.string.pocket_copy_link else R.string.pocket_copy)
    val openWords = stringResource(if (link) R.string.pocket_open_link else R.string.pocket_open_page)
    val edit = stringResource(R.string.pocket_edit)
    val delete = stringResource(R.string.pocket_delete)
    val tapWords = when {
        link && canOpen -> openWords
        else -> stringResource(if (open) R.string.pocket_show_less else R.string.pocket_show_more)
    }
    val lines = buildList {
        add(MenuLine(copy, UmIcons.Copy) { act(PocketAct.Copy(item.text)) })
        if (canOpen) add(MenuLine(openWords, UmIcons.BoxArrowUpRight) { act(PocketAct.Open(page)) })
        add(MenuLine(edit, UmIcons.Folder2) { act(PocketAct.Edit(item.id)) })
        add(MenuLine(delete, UmIcons.Trash3Fill, danger = true) { act(PocketAct.Delete(item.id)) })
    }

    val meta = listOfNotNull(
        // A link has its address on the line above.
        host.takeIf { !link && !inSite && it.isNotEmpty() },
        if (item.kind == "code") remember(item.text) { detectLanguage(item.text.take(2000)) }.takeIf { it != "Code" } else null,
        age(item.updatedAt, state),
    ) + state.folders.filter { it.id in item.folderIds }.map { it.name }

    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier
                .weight(1f)
                .combinedClickable(onClickLabel = tapWords, onLongClick = { menu = true }) {
                    if (link && canOpen) act(PocketAct.Open(page)) else toggle()
                }
                .semantics {
                    customActions = lines.map { line ->
                        CustomAccessibilityAction(line.name) {
                            line.run()
                            true
                        }
                    }
                }
                .padding(vertical = 10.dp),
            Arrangement.spacedBy(12.dp),
            Alignment.CenterVertically,
        ) {
            Box(Modifier.size(32.dp).background(colors.accent.copy(alpha = 0.12f), CircleShape), Alignment.Center) {
                Icon(painterResource(kindIcon(item.kind)), stringResource(kindName(item.kind)), Modifier.size(14.dp), tint = colors.accent)
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                val more = if (open) Int.MAX_VALUE else null
                when {
                    link -> {
                        Text(title, UmTheme.type.rowTitle.copy(fontSize = 13.sp), maxLines = 1)
                        Text(middleEllipsis(item.text.substringAfter("://").removeSuffix("/")), UmTheme.type.rowMeta, maxLines = 1)
                    }
                    item.kind == "code" -> {
                        val wrap = state.wrapCode
                        Text(
                            item.text,
                            UmTheme.type.mono,
                            if (wrap) Modifier else Modifier.horizontalScroll(rememberScrollState()),
                            maxLines = more ?: 6,
                            softWrap = wrap,
                        )
                    }
                    else -> Text(
                        item.text,
                        UmTheme.type.prose.copy(lineHeight = 20.sp),
                        maxLines = more ?: if (item.kind == "sentence") 2 else 4,
                    )
                }
                Text(meta.joinToString(" · "), UmTheme.type.rowMeta, maxLines = 1)
            }
        }
        Box {
            UmIconButton(
                R.drawable.ic_expense_more,
                stringResource(R.string.pocket_options, title.take(60).replace('\n', ' ')),
                { menu = true },
            )
            DropdownMenu(menu, { menu = false }, containerColor = colors.modalBg) {
                for (line in lines) {
                    val color = if (line.danger) colors.danger else colors.ink3
                    DropdownMenuItem(
                        text = { Text(line.name, UmTheme.type.body.copy(color = if (line.danger) colors.danger else colors.ink1)) },
                        leadingIcon = { Icon(painterResource(line.icon), null, Modifier.size(14.dp), tint = color) },
                        onClick = {
                            menu = false
                            line.run()
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun Text(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    maxLines: Int = Int.MAX_VALUE,
    softWrap: Boolean = true,
) {
    BasicText(text, modifier, style, maxLines = maxLines, softWrap = softWrap, overflow = TextOverflow.Ellipsis)
}
