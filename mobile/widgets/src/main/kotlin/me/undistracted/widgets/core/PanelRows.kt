package me.undistracted.widgets.core

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmGo
import me.undistracted.design.ui.UmLocked
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmToggle
import me.undistracted.design.ui.rememberMoved
import me.undistracted.model.shared.Shared
import me.undistracted.widgets.R

// The rows that the settings of several widgets share.

/** Where settings are written. It lives with the process: "Done" right after a change must not drop it. */
internal val SettingsWrites = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

private val NEPALI = setOf("bs", "ne", "bikramSambat")

/** A name, what it is for and under it one of a few choices. A tap on the picked one writes nothing. */
@Composable
fun <T> SegmentedRow(label: String, hint: String?, options: List<UmOption<T>>, selected: T, choose: (T) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        UmRow(label, description = hint)
        val (shown, move) = rememberMoved(selected)
        UmSegmented(options, shown, {
            if (it != shown) {
                move(it)
                choose(it)
            }
        }, label)
    }
}

/** As [SegmentedRow] for a long list. */
@Composable
fun <T> SelectRow(label: String, hint: String?, options: List<UmOption<T>>, selected: T, choose: (T) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        UmRow(label, description = hint)
        val (shown, move) = rememberMoved(selected)
        UmSelect(options, shown, {
            if (it != shown) {
                move(it)
                choose(it)
            }
        }, label)
    }
}

@Composable
fun ToggleRow(label: String, hint: String?, on: Boolean, change: (Boolean) -> Unit) {
    UmRow(label, description = hint, trailing = { UmToggle(on, change, label) })
}

/**
 * "Calendar" of one widget: as in Settings, English or Nepali. [value] is what is stored and
 * [words] what this widget stores for English and for Nepali.
 */
@Composable
fun CalendarRow(value: String, words: Pair<String, String>, set: (String) -> Unit) {
    val (ad, bs) = words
    val shown = when (value) {
        "system" -> "system"
        in NEPALI -> bs
        else -> ad
    }
    SegmentedRow(
        stringResource(R.string.w_calendar),
        stringResource(R.string.w_calendar_hint),
        listOf(
            UmOption("system", stringResource(R.string.w_follow)),
            UmOption(ad, stringResource(R.string.w_ad)),
            UmOption(bs, stringResource(R.string.w_bs)),
        ),
        shown,
        set,
    )
}

/** "Color" of one widget, which counts in Retro only. [value] is "" for Automatic. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ColorRow(value: String, retro: Boolean, changeStyle: () -> Unit, set: (String) -> Unit) {
    val label = stringResource(R.string.w_color)
    val auto = stringResource(R.string.w_color_auto)
    val colors = Shared.retro.colors.map { Triple(it.id, it.name, it.hex) } + listOf(
        Triple("black", stringResource(R.string.w_color_black), Shared.retro.black),
        Triple("white", stringResource(R.string.w_color_white), Shared.retro.white),
    )
    val (shown, move) = rememberMoved(value)
    val picked = colors.firstOrNull { it.first == shown }
    val choose = { id: String ->
        move(id)
        set(id)
    }
    Column(Modifier.fillMaxWidth()) {
        UmRow(label, description = picked?.second ?: auto)
        UmLocked(
            !retro,
            label,
            stringResource(R.string.w_color_locked),
            go = UmGo(stringResource(R.string.w_change_style), changeStyle),
        ) {
            FlowRow(Modifier.fillMaxWidth().selectableGroup().semantics { contentDescription = label }) {
                Swatch(auto, null, picked == null) { if (picked != null) choose("") }
                for ((id, name, hex) in colors) {
                    Swatch(name, Color(android.graphics.Color.parseColor(hex)), id == shown) { if (id != shown) choose(id) }
                }
            }
        }
    }
}

/** A round of one color, a plain ring with "A" for Automatic. */
@Composable
private fun Swatch(name: String, color: Color?, on: Boolean, pick: () -> Unit) {
    val colors = UmTheme.colors
    Box(
        Modifier
            .size(48.dp)
            .selectable(on, role = Role.RadioButton, onClick = pick)
            .semantics { contentDescription = name },
        Alignment.Center,
    ) {
        Box(
            Modifier.size(36.dp).then(if (on) Modifier.border(2.dp, colors.ink1, CircleShape) else Modifier),
            Alignment.Center,
        ) {
            Box(
                Modifier
                    .size(28.dp)
                    .then(if (color != null) Modifier.background(color, CircleShape) else Modifier)
                    .border(1.dp, colors.ink1.copy(alpha = 0.25f), CircleShape),
                Alignment.Center,
            ) {
                if (color == null) Text("A", style = UmTheme.type.label)
            }
        }
    }
}
