package me.undistracted.app.occasions

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.app.countdown.Figure
import me.undistracted.app.countdown.Head
import me.undistracted.app.countdown.Option
import me.undistracted.app.countdown.SIDE
import me.undistracted.app.countdown.Sheet
import me.undistracted.app.countdown.WhichCountdown
import me.undistracted.app.countdown.Words
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar

/** The days, soonest first. */
@Composable
internal fun OccasionsScreen(state: OccasionsState, act: (OccasionsAct) -> Unit) {
    // The day that waits for the answer to "Which countdown?".
    var which by rememberSaveable { mutableStateOf<String?>(null) }

    fun count(id: String) {
        if (state.widgets.size == 1) act(OccasionsAct.Count(id, state.widgets.first())) else which = id
    }

    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize().padding(top = 12.dp)) {
            Head(
                stringResource(R.string.occasions_title), { act(OccasionsAct.Back) },
                stringResource(R.string.occasions_add), { act(OccasionsAct.Add) }, state.loading,
            )
            if (state.failed) {
                UmNotice(stringResource(R.string.occasions_full), Modifier.padding(horizontal = SIDE), tone = UmTone.Warn)
            }
            if (!state.loading) {
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = SIDE, end = SIDE, top = 8.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (state.days.isEmpty()) {
                        item(key = "empty") {
                            Sheet("occasions empty", { act(OccasionsAct.Add) }) {
                                Words(
                                    stringResource(R.string.occasions_empty),
                                    UmTheme.type.body.copy(fontSize = 19.sp, fontWeight = FontWeight.Bold),
                                )
                            }
                        }
                    }
                    items(state.days, key = { it.day.id }) { item -> Day(item, act, ::count) }
                }
            }
        }
        state.removed?.let {
            UmUndoBar(
                stringResource(R.string.occasions_removed, it.item.name),
                { act(OccasionsAct.Undo) },
                { act(OccasionsAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = it.number,
            )
        }
    }
    which?.let { id -> WhichCountdown(state.widgets, { which = null }) { act(OccasionsAct.Count(id, it)) } }
}

/** A day of one's own is changed by a tap. One of Google Contacts only has its options. */
@Composable
private fun Day(item: DayItem, act: (OccasionsAct) -> Unit, count: (String) -> Unit) {
    val colors = UmTheme.colors
    val row = item.row
    val edit = stringResource(R.string.occasions_row_edit)
    val counting = stringResource(if (item.counted) R.string.occasions_stop_counting else R.string.occasions_count_down)
    val delete = stringResource(R.string.occasions_delete)
    val options = buildList {
        if (row.own) add(Option(edit, UmIcons.PencilFill) { act(OccasionsAct.Edit(row.id)) })
        add(Option(counting, if (item.counted) UmIcons.Pin else UmIcons.PinFill) { count(row.id) })
        if (row.own) add(Option(delete, UmIcons.Trash3Fill, danger = true) { act(OccasionsAct.Delete(row.id)) })
    }
    val open: (() -> Unit)? = { act(OccasionsAct.Edit(row.id)) }
    Sheet(row.id, open.takeIf { row.own }, options = options) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            val own = Color(android.graphics.Color.parseColor(row.color))
            Box(Modifier.size(40.dp).background(colors.mono(own), CircleShape).clearAndSetSemantics {}, Alignment.Center) {
                Words(
                    row.letter,
                    UmTheme.type.body.copy(
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (colors.mono(own) == own) colors.onSolid else colors.cardBg,
                    ),
                )
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                Words(row.title, UmTheme.type.body.copy(fontSize = 17.sp, fontWeight = FontWeight.Bold))
                val mark = stringResource(R.string.occasions_from_google).takeUnless { row.own }
                Words(
                    listOfNotNull(row.what, mark).joinToString(" · "),
                    UmTheme.type.caption.copy(fontSize = 13.sp, color = colors.ink3),
                )
            }
            if (row.days in 2..60) {
                Figure("${row.days}", "days", 34.sp)
            } else {
                Words(
                    row.due,
                    UmTheme.type.body.copy(fontWeight = FontWeight.Bold, color = if (row.days == 0L) colors.accent else colors.ink2),
                )
            }
        }
    }
}
