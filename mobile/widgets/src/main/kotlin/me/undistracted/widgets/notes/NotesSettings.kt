package me.undistracted.widgets.notes

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import me.undistracted.data.notes.notes
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmLocked
import me.undistracted.design.ui.UmOption
import me.undistracted.model.notes.Note
import me.undistracted.model.notes.noteLines
import me.undistracted.model.notes.readable
import me.undistracted.widgets.R
import me.undistracted.widgets.core.CalendarRow
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SelectRow
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.ToggleRow
import me.undistracted.widgets.core.WidgetPanel

private const val LAST = ""

/** The top bar of Note Mode and, on this phone, which note the widget shows. */
object NotesPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        if (scope.placed) WhichNote(scope)
        fun on(field: String) = (scope.settings[field] as? JsonPrimitive)?.booleanOrNull ?: true
        val clock = on("showClock")
        Text(
            stringResource(R.string.w_notes_mode),
            Modifier.semantics { heading() },
            style = UmTheme.type.label,
        )
        ToggleRow(stringResource(R.string.w_notes_clock), stringResource(R.string.w_notes_clock_hint), clock) {
            scope.set("showClock", JsonPrimitive(it))
        }
        UmLocked(!clock, stringResource(R.string.w_calendar), stringResource(R.string.w_notes_clock_locked)) {
            CalendarRow((scope.settings["dateFormat"] as? JsonPrimitive)?.content ?: "system", "gregorian" to "bikramSambat") {
                scope.set("dateFormat", JsonPrimitive(it))
            }
        }
        ToggleRow(stringResource(R.string.w_notes_weather), stringResource(R.string.w_notes_weather_hint), on("showWeather")) {
            scope.set("showWeather", JsonPrimitive(it))
        }
    }

    @Composable
    private fun WhichNote(scope: PanelScope) {
        val repo = remember(scope.ws, scope.key.instanceId) { scope.ws.notes(scope.key.instanceId) }
        val notes by produceState(emptyList<Note>(), repo) { repo.all.collect { value = it } }
        if (notes.size < 2) return
        val hidden = scope.key.local["hide"] == JsonPrimitive(true)
        val options = notes.mapIndexed { i, note ->
            val first = noteLines(note.text).firstOrNull { it.text.isNotBlank() }?.text.orEmpty()
            val title = if (hidden) "" else TextFit.cut(readable(first).trim(), 60)
            UmOption(note.id, title.ifEmpty { stringResource(R.string.w_notes_number, i + 1) })
        }
        val picked = (scope.key.local[PICKED] as? JsonPrimitive)?.content.orEmpty()
        SelectRow(
            stringResource(R.string.w_notes_which),
            stringResource(R.string.w_hide_hint),
            listOf(UmOption(LAST, stringResource(R.string.w_notes_last))) + options,
            if (options.any { it.value == picked }) picked else LAST,
        ) { scope.setLocal(PICKED, if (it == LAST) null else JsonPrimitive(it)) }
    }
}
