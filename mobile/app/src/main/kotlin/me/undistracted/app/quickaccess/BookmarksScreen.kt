package me.undistracted.app.quickaccess

import android.graphics.BitmapFactory
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.data.bookmark.BookmarkData
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmEmpty
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar
import me.undistracted.design.umCard
import me.undistracted.model.bookmark.BOOKMARK_LIMIT
import me.undistracted.model.bookmark.BOOKMARK_WARN
import me.undistracted.model.bookmark.Bookmark
import me.undistracted.model.bookmark.getHostname
import me.undistracted.model.bookmark.nameHue
import me.undistracted.design.R as DesignR

private val SIDE = 20.dp

/** [ws] is where the icons are kept, without it each site shows its letter. */
@Composable
internal fun BookmarksScreen(state: BookmarksState, ws: Workspace?, act: (BookmarksAct) -> Unit) {
    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize().padding(top = 12.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = SIDE, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), { act(BookmarksAct.Back) })
                BasicText(
                    stringResource(R.string.quickaccess_title),
                    Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
                    UmTheme.type.heading.copy(fontSize = 26.sp, fontWeight = FontWeight.Bold),
                )
                if (!state.loading) {
                    UmIconButton(UmIcons.PlusLg, stringResource(R.string.quickaccess_add), { act(BookmarksAct.Add) }, accent = true)
                }
            }
            Column(
                // Room at the foot for the undo bar.
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = SIDE, end = SIDE, bottom = 96.dp),
                Arrangement.spacedBy(12.dp),
            ) {
                if (state.failed) UmNotice(stringResource(R.string.quickaccess_failed), tone = UmTone.Warn)
                if (state.loading) return@Column
                if (state.all.size >= BOOKMARK_WARN) {
                    UmNotice(stringResource(R.string.quickaccess_limit, state.all.size, BOOKMARK_LIMIT), tone = UmTone.Warn)
                }
                if (state.all.isEmpty()) {
                    UmEmpty(
                        stringResource(R.string.quickaccess_empty),
                        text = stringResource(R.string.quickaccess_empty_text),
                        icon = UmIcons.Grid3x3GapFill,
                    ) {
                        UmButton(
                            stringResource(R.string.quickaccess_add),
                            { act(BookmarksAct.Add) },
                            kind = UmButtonKind.Primary,
                            size = UmButtonSize.Sm,
                        )
                    }
                } else {
                    Column(Modifier.fillMaxWidth().umCard("bookmarks")) {
                        for (bookmark in state.all) {
                            androidx.compose.runtime.key(bookmark.url) { Line(bookmark, ws, act) }
                        }
                    }
                }
            }
        }
        state.removed?.let {
            UmUndoBar(
                stringResource(R.string.quickaccess_removed, it.item.name),
                { act(BookmarksAct.Undo) },
                { act(BookmarksAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = it.number,
            )
        }
    }
}

/** The icon of the site, else its first letter on the color of its name. */
@Composable
private fun Mark(bookmark: Bookmark, ws: Workspace?) {
    val icon by produceState<ImageBitmap?>(null, ws, bookmark.url, bookmark.iconMode) {
        value = if (ws == null || bookmark.iconMode == "letter") {
            null
        } else {
            BookmarkData.icon(ws, bookmark.url)?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
        }
    }
    val picture = icon
    if (picture != null) {
        Image(picture, null, Modifier.size(36.dp))
        return
    }
    val colors = UmTheme.colors
    val brand = Color.hsl(nameHue(getHostname(bookmark.url)).toFloat(), 0.62f, 0.48f)
    val letter = bookmark.name.let { if (it.isEmpty()) "" else String(Character.toChars(it.codePointAt(0))).uppercase() }
    Box(
        Modifier.size(36.dp).background(colors.mono(brand), RoundedCornerShape(10.dp)).clearAndSetSemantics {},
        Alignment.Center,
    ) {
        BasicText(
            letter,
            style = UmTheme.type.rowTitle.copy(
                color = if (colors.mono(brand) == brand) colors.onSolid else colors.cardBg,
                fontWeight = FontWeight.Bold,
            ),
        )
    }
}

/** A tap opens the site. A hold gives Edit and Delete, which TalkBack has as actions. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Line(bookmark: Bookmark, ws: Workspace?, act: (BookmarksAct) -> Unit) {
    val colors = UmTheme.colors
    var menu by remember { mutableStateOf(false) }
    val open = stringResource(R.string.quickaccess_open)
    val edit = stringResource(R.string.quickaccess_edit_row)
    val remove = stringResource(R.string.quickaccess_delete)
    Box {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 60.dp)
                .combinedClickable(onClickLabel = open, onLongClick = { menu = true }) { act(BookmarksAct.Open(bookmark.url)) }
                .semantics {
                    customActions = listOf(
                        CustomAccessibilityAction(edit) {
                            act(BookmarksAct.Edit(bookmark.url))
                            true
                        },
                        CustomAccessibilityAction(remove) {
                            act(BookmarksAct.Delete(bookmark.url))
                            true
                        },
                    )
                }
                .padding(horizontal = 16.dp, vertical = 10.dp),
            Arrangement.spacedBy(14.dp),
            Alignment.CenterVertically,
        ) {
            Mark(bookmark, ws)
            Column(Modifier.weight(1f)) {
                BasicText(
                    bookmark.name,
                    style = UmTheme.type.rowTitle.copy(fontSize = 17.sp, color = colors.ink1),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                BasicText(
                    getHostname(bookmark.url),
                    style = UmTheme.type.rowMeta.copy(fontSize = 13.sp, color = colors.ink3),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        DropdownMenu(menu, { menu = false }, containerColor = colors.modalBg) {
            for ((words, what) in listOf(edit to BookmarksAct.Edit(bookmark.url), remove to BookmarksAct.Delete(bookmark.url))) {
                DropdownMenuItem(
                    text = {
                        BasicText(words, style = UmTheme.type.body.copy(color = if (what is BookmarksAct.Delete) colors.danger else colors.ink1))
                    },
                    onClick = {
                        menu = false
                        act(what)
                    },
                )
            }
        }
    }
}
