package me.undistracted.app.countdown

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.UmTone
import me.undistracted.design.ui.UmUndoBar

/** What the widget shows on top, then the countdowns. */
@Composable
internal fun CountdownScreen(state: CountdownState, act: (CountdownAct) -> Unit) {
    var picking by rememberSaveable { mutableStateOf(false) }
    // The key that waits for the answer to "Which countdown?".
    var which by rememberSaveable { mutableStateOf<String?>(null) }

    fun pin(key: String) {
        if (state.widgets.size == 1) act(CountdownAct.Pin(key, state.widgets.first())) else which = key
    }

    Box(Modifier.fillMaxSize(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxSize().padding(top = 12.dp)) {
            Head(
                stringResource(R.string.countdown_title), { act(CountdownAct.Back) },
                stringResource(R.string.countdown_add), { act(CountdownAct.Add) }, state.loading,
            )
            if (state.failed) {
                UmNotice(stringResource(R.string.countdown_full), Modifier.padding(horizontal = SIDE), tone = UmTone.Warn)
            }
            if (!state.loading) {
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = SIDE, end = SIDE, top = 8.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    val hero = state.hero
                    if (hero != null && !hero.empty) {
                        item(key = "hero") {
                            Sheet("countdown hero", { picking = true }, click = stringResource(R.string.countdown_to)) {
                                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Words(
                                        stringResource(if (hero.gone) R.string.countdown_gone else R.string.countdown_on_widget),
                                        UmTheme.type.caption.copy(fontSize = 13.sp, color = UmTheme.colors.ink3),
                                    )
                                    Figure(hero.big, hero.unit, 96.sp)
                                    Words(hero.title, UmTheme.type.body.copy(fontSize = 19.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center))
                                    Words(hero.date, UmTheme.type.caption.copy(fontSize = 13.sp, color = UmTheme.colors.ink3))
                                }
                            }
                        }
                    }
                    if (state.rows.isEmpty()) {
                        item(key = "empty") {
                            Sheet("countdown empty", { act(CountdownAct.Add) }) {
                                Words(
                                    stringResource(R.string.countdown_empty),
                                    UmTheme.type.body.copy(fontSize = 19.sp, fontWeight = FontWeight.Bold),
                                )
                            }
                        }
                    }
                    items(state.rows, key = { it.item.id }) { row ->
                        val key = "custom:${row.item.id}"
                        val on = state.pinned == key
                        Sheet(
                            row.item.id,
                            { act(CountdownAct.Edit(row.item.id)) },
                            Modifier.alpha(if (row.over) 0.5f else 1f),
                            click = stringResource(R.string.countdown_row_edit),
                            options = listOf(
                                Option(stringResource(R.string.countdown_row_edit), UmIcons.PencilFill) { act(CountdownAct.Edit(row.item.id)) },
                                Option(
                                    stringResource(if (on) R.string.countdown_unpin else R.string.countdown_show),
                                    if (on) UmIcons.Pin else UmIcons.PinFill,
                                ) { pin(if (on) "" else key) },
                                Option(stringResource(R.string.countdown_delete), UmIcons.Trash3Fill, danger = true) {
                                    act(CountdownAct.Delete(row.item.id))
                                },
                            ),
                        ) { FigureRow(row.face.big, row.face.unit, row.item.title, row.face.date) }
                    }
                }
            }
        }
        state.removed?.let {
            UmUndoBar(
                stringResource(R.string.countdown_removed, it.item.title),
                { act(CountdownAct.Undo) },
                { act(CountdownAct.UndoGone) },
                Modifier.align(Alignment.BottomCenter),
                id = it.number,
            )
        }
    }

    if (picking) {
        val title = stringResource(R.string.countdown_to)
        val automatic = stringResource(R.string.countdown_automatic)
        UmStepDialog(
            title = title,
            icon = UmIcons.HourglassSplit,
            onClose = { picking = false },
            steps = listOf(
                UmStep(title) {
                    val all = listOf("" to automatic) + state.choices.map { it.key to it.title }
                    for ((key, name) in all) {
                        UmRow(
                            name,
                            selected = state.pinned == key,
                            onClick = {
                                picking = false
                                pin(key)
                            },
                        )
                    }
                },
            ),
        )
    }
    which?.let { key -> WhichCountdown(state.widgets, { which = null }) { act(CountdownAct.Pin(key, it)) } }
}

/** With two countdown widgets or more: which one shows it. */
@Composable
internal fun WhichCountdown(widgets: List<String>, close: () -> Unit, pick: (String) -> Unit) {
    val title = stringResource(R.string.countdown_which)
    val names = widgets.mapIndexed { i, id -> id to stringResource(R.string.countdown_widget_number, i + 1) }
    UmStepDialog(
        title = title,
        icon = UmIcons.PinFill,
        onClose = close,
        steps = listOf(
            UmStep(title) {
                Column(Modifier.fillMaxWidth()) {
                    for ((id, name) in names) {
                        UmRow(name, onClick = {
                            close()
                            pick(id)
                        })
                    }
                }
            },
        ),
    )
}
