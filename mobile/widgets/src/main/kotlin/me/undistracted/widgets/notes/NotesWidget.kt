package me.undistracted.widgets.notes

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.glance.GlanceId
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import me.undistracted.data.notes.notes
import me.undistracted.data.store.Workspace
import me.undistracted.design.WidgetTheme
import me.undistracted.model.notes.Inline
import me.undistracted.model.notes.LineKind
import me.undistracted.model.notes.Note
import me.undistracted.model.notes.NoteLine
import me.undistracted.model.notes.noteLines
import me.undistracted.model.notes.readable
import me.undistracted.model.notes.renderInline
import me.undistracted.model.notes.toggleCheck
import me.undistracted.widgets.R
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.UmAction
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPusher
import me.undistracted.widgets.core.WidgetSpec
import me.undistracted.widgets.core.key

/**
 * One line of the note as it is shown. [line] is its place in the note and [mark] tells
 * whether the note still has these words there when the row is tapped. [sign] is the number
 * of a numbered item.
 */
@Serializable
data class NoteRow(
    val line: Int,
    val kind: LineKind,
    val text: String,
    val sign: String = "",
    val depth: Int = 0,
    val checked: Boolean = false,
    val mark: Int = 0,
)

/**
 * The note that is shown, the [index]th (from 0) of [total]. [total] is 0 when there is no
 * note. [title] is empty when the first line is no title. A [hidden] one has no words.
 */
@Serializable
data class NotesData(
    val id: String = "",
    val title: String = "",
    val rows: List<NoteRow> = emptyList(),
    val index: Int = 0,
    val total: Int = 0,
    val hidden: Boolean = false,
)

private const val INDEX = "index"

private fun words(parts: List<Inline>): String = parts.joinToString("") {
    when (it) {
        is Inline.Words -> it.text
        Inline.Break -> " "
        is Inline.Web -> it.text
        is Inline.Code -> it.text
        is Inline.Link -> words(it.children)
        is Inline.Styled -> words(it.children)
    }
}

/** The words of one line without its signs. */
private fun shown(text: String) = words(renderInline(readable(text))).trim()

private fun row(at: Int, line: NoteLine): NoteRow? {
    val text = when (line.kind) {
        LineKind.Fence -> return null
        LineKind.Code -> line.source
        LineKind.Rule -> ""
        else -> shown(line.text)
    }
    return NoteRow(
        line = at,
        kind = line.kind,
        text = TextFit.cut(text),
        sign = if (line.kind == LineKind.Number) line.sign.trim() else "",
        depth = (line.lead.length / 2).coerceAtMost(2),
        checked = line.checked,
        mark = line.text.hashCode(),
    )
}

private fun blank(row: NoteRow) = row.kind == LineKind.Text && row.text.isEmpty()

/** The field of `binding.local` that holds the id of a picked note. */
internal const val PICKED = "note"

/** The place of the shown note: the picked one, else the one the arrows stopped at. */
private fun shownAt(local: JsonObject, notes: List<Note>): Int {
    val picked = (local[PICKED] as? JsonPrimitive)?.content
    val at = notes.indexOfFirst { it.id == picked }
    if (at >= 0) return at
    return ((local[INDEX] as? JsonPrimitive)?.intOrNull ?: 0).coerceIn(0, (notes.size - 1).coerceAtLeast(0))
}

private fun dataOf(notes: List<Note>, local: JsonObject): NotesData {
    // The extension empties the last note and does not remove it.
    if (notes.isEmpty() || (notes.size == 1 && notes[0].text.isBlank())) return NotesData()
    val index = shownAt(local, notes)
    val note = notes[index]
    if (local["hide"] == JsonPrimitive(true)) {
        return NotesData(id = note.id, index = index, total = notes.size, hidden = true)
    }
    val lines = noteLines(note.text)
    // The first line is the title. A list item stays in the text, where it can be ticked.
    val titled = lines.first().kind.let { it == LineKind.Text || it == LineKind.Heading }
    val rows = lines.withIndex().drop(if (titled) 1 else 0).asSequence()
        .mapNotNull { (at, line) -> row(at, line) }
        .dropWhile(::blank)
        .take(WIDGET_ROWS)
        .toList()
    return NotesData(
        id = note.id,
        title = if (titled) TextFit.cut(shown(lines.first().text)) else "",
        rows = rows.dropLastWhile(::blank),
        index = index,
        total = notes.size,
    )
}

object NotesWidget : WidgetSpec<NotesData> {
    override val type = "notes"
    override val panel = NotesPanel
    override val sharesList = true
    override val serializer = NotesData.serializer()
    override val hideLabel = R.string.w_notes_hide

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): NotesData =
        dataOf(ws.notes(key.instanceId).now(), key.local)

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.notes(key.instanceId).all.map {}

    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null

    override fun samples(): Map<String, NotesData> {
        fun text(line: Int, words: String) = NoteRow(line, LineKind.Text, words)
        fun check(line: Int, words: String, done: Boolean = false) =
            NoteRow(line, LineKind.Check, words, checked = done, mark = words.hashCode())
        fun item(line: Int, words: String) = NoteRow(line, LineKind.Bullet, words)
        val rows = listOf(
            check(2, "Confirm pricing page copy", done = true),
            check(3, "Record the 60 second demo"),
            check(4, "Write the post for Tuesday"),
            text(5, ""),
            NoteRow(6, LineKind.Heading, "Before we ship"),
            text(7, "Ask the team to try the first run on an old phone and note every stop."),
            item(8, "Collect three customer quotes"),
            item(9, "किराना सामान ल्याउने"),
            NoteRow(10, LineKind.Number, "Send the build to testers", sign = "1."),
            NoteRow(11, LineKind.Number, "Read what comes back", sign = "2."),
            NoteRow(12, LineKind.Rule, ""),
            NoteRow(13, LineKind.Quote, "Small and done beats big and late."),
        )
        return linkedMapOf(
            "full" to NotesData("note_1", "Launch checklist", rows, index = 0, total = 3),
            "empty" to NotesData(),
            "hidden" to NotesData("note_2", index = 1, total = 3, hidden = true),
        )
    }

    @Composable
    override fun Face(data: NotesData, box: FaceBox, theme: WidgetTheme) = NotesFace(data, box, theme)
}

/** Previous and next. Which note is shown is a choice of this phone, kept in the binding. */
class StepNote : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) =
        perform(context, GlanceAppWidgetManager(context).getAppWidgetId(glanceId), parameters)

    internal suspend fun perform(context: Context, appWidgetId: Int, parameters: ActionParameters) {
        val pusher = WidgetPusher.of(context) ?: return
        val row = pusher.binding(appWidgetId) ?: return
        val key = row.key()
        val ws = pusher.workspace(key.profileId) ?: return
        if (!Bindings.present(ws, key.type, key.instanceId)) return pusher.flush()
        val notes = ws.notes(key.instanceId).now()
        if (notes.isEmpty()) return pusher.flush()
        val next = (shownAt(key.local, notes) + (parameters[BY] ?: 0)).coerceIn(0, notes.size - 1)
        pusher.bind(row.copy(local = JsonObject(key.local - PICKED + (INDEX to JsonPrimitive(next))).toString()))
    }

    companion object {
        val BY = ActionParameters.Key<Int>("by")
    }
}

/**
 * A tap on a checklist row. It asks for one state, so two taps on an old face do not undo
 * each other, and it does nothing when the line no longer has the words that were shown.
 */
class TickNote : UmAction() {
    override suspend fun act(context: Context, ws: Workspace, key: WidgetKey, parameters: ActionParameters) {
        val id = parameters[NOTE] ?: return
        val at = parameters[LINE] ?: return
        val on = parameters[ON] ?: return
        val notes = ws.notes(key.instanceId)
        val base = notes.registerNow(id) ?: return
        val note = notes.now().firstOrNull { it.id == id } ?: return
        val line = noteLines(note.text).getOrNull(at) ?: return
        if (line.kind != LineKind.Check || line.text.hashCode() != parameters[MARK] || line.checked == on) return
        notes.save(id, toggleCheck(note.text, at), base)
    }

    companion object {
        val NOTE = ActionParameters.Key<String>("note")
        val LINE = ActionParameters.Key<Int>("line")
        val MARK = ActionParameters.Key<Int>("mark")
        val ON = ActionParameters.Key<Boolean>("on")
    }
}

class NotesGlance : UmGlanceWidget(NotesWidget)

class NotesReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = NotesGlance()
}
