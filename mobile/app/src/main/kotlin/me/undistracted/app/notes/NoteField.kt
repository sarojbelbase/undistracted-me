package me.undistracted.app.notes

import android.content.ClipData
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.content.consume
import androidx.compose.foundation.content.contentReceiver
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.OutputTransformation
import androidx.compose.foundation.text.input.TextFieldBuffer
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import me.undistracted.app.R
import me.undistracted.design.UmColors
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.notes.cleanAddress

internal fun lookStyle(look: Look, c: UmColors): SpanStyle = when (look) {
    Look.Sign -> SpanStyle(color = c.ink5)
    Look.Marker -> SpanStyle(color = c.accent, fontWeight = FontWeight.Bold)
    Look.Title -> SpanStyle(fontSize = 1.3.em, fontWeight = FontWeight.Bold)
    Look.H1 -> SpanStyle(fontSize = 1.5.em, fontWeight = FontWeight.Bold)
    Look.H2 -> SpanStyle(fontSize = 1.3.em, fontWeight = FontWeight.Bold)
    Look.H3 -> SpanStyle(fontSize = 1.15.em, fontWeight = FontWeight.Bold)
    Look.Bold -> SpanStyle(fontWeight = FontWeight.Bold)
    Look.Italic -> SpanStyle(fontStyle = FontStyle.Italic)
    Look.Underline -> SpanStyle(textDecoration = TextDecoration.Underline)
    Look.Strike -> SpanStyle(textDecoration = TextDecoration.LineThrough)
    Look.Highlight -> SpanStyle(background = c.mono(c.sunrise).copy(alpha = 0.3f))
    Look.Code -> SpanStyle(fontFamily = FontFamily.Monospace, background = c.ink1.copy(alpha = 0.07f))
    Look.Quote -> SpanStyle(fontStyle = FontStyle.Italic, color = c.ink3)
    Look.Done -> SpanStyle(color = c.ink5, textDecoration = TextDecoration.LineThrough)
    Look.Link -> SpanStyle(color = c.accent, textDecoration = TextDecoration.Underline)
}

/** Dresses the signs. The text stays as it is. */
private class NoteOutput(private val colors: UmColors) : OutputTransformation {
    override fun TextFieldBuffer.transformOutput() {
        for (piece in styles(asCharSequence().toString())) addStyle(lookStyle(piece.look, colors), piece.from, piece.to)
    }
}

private fun TextFieldState.now() = Edited(text.toString(), selection.min, selection.max)

private fun TextFieldState.put(next: Edited) = edit { put(next) }

private fun TextFieldBuffer.put(next: Edited) {
    // Only what differs, so a long note is not laid out again from its start.
    val old = asCharSequence()
    var from = 0
    while (from < old.length && from < next.text.length && old[from] == next.text[from]) from++
    var same = 0
    while (same < old.length - from && same < next.text.length - from && old[old.length - 1 - same] == next.text[next.text.length - 1 - same]) same++
    replace(from, old.length - same, next.text.substring(from, next.text.length - same))
    selection = TextRange(next.from.coerceIn(0, length), next.to.coerceIn(0, length))
}

/** One change that a button or a paste asked for: a step of its own in the history. */
internal fun TextFieldState.change(history: NoteHistory, make: (Edited) -> Edited) {
    val before = now()
    val next = make(before)
    if (next.text != before.text) history.record(before, next.to, step = true)
    put(next)
}

internal fun TextFieldState.undo(history: NoteHistory) {
    history.undo(now())?.let(::put)
}

internal fun TextFieldState.redo(history: NoteHistory) {
    history.redo(now())?.let(::put)
}

/** Keys: Enter goes on with a list, and every change is kept for undo. */
private class NoteInput(private val history: NoteHistory) : InputTransformation {
    override fun TextFieldBuffer.transformInput() {
        if (changes.changeCount == 0) return
        val range = changes.getRange(0)
        val was = changes.getOriginalRange(0)
        val added = asCharSequence().substring(range.min, range.max)
        val before = originalText.toString()
        if (added == "\n") {
            continued(asCharSequence().toString(), range.min)?.let { next ->
                history.record(Edited(before, originalSelection.min, originalSelection.max), next.from, step = true)
                put(next)
                return
            }
        }
        val word = added.any { it.isWhitespace() } || (was.length > 0 && added.isEmpty() && originalSelection.length > 0)
        history.record(Edited(before, originalSelection.min, originalSelection.max), selection.max, word = word)
    }
}

/** The text of a note, one field for all of it. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun NoteField(
    text: TextFieldState,
    history: NoteHistory,
    ready: Boolean,
    modifier: Modifier = Modifier,
    lines: TextFieldLineLimits = TextFieldLineLimits.MultiLine(),
    scroll: ScrollState = rememberScrollState(),
) {
    val colors = UmTheme.colors
    val style = UmTheme.type.prose.copy(fontSize = UmTheme.type.body.fontSize * 1.15f, lineHeight = 1.6.em)
    val name = stringResource(R.string.notes_field)
    val hint = stringResource(R.string.notes_body)
    val output = remember(colors) { NoteOutput(colors) }
    val input = remember(history) { NoteInput(history) }
    BasicTextField(
        state = text,
        modifier = modifier
            // Formatted text from another app arrives as signs.
            .contentReceiver { content ->
                content.consume { item: ClipData.Item ->
                    val note = item.htmlText?.let(::htmlToNote)
                    if (note.isNullOrEmpty() || !ready) {
                        false
                    } else {
                        text.change(history) { now ->
                            Edited(now.text.substring(0, now.from) + note + now.text.substring(now.to), now.from + note.length)
                        }
                        true
                    }
                }
            }
            .semantics { contentDescription = name },
        readOnly = !ready,
        inputTransformation = input,
        outputTransformation = output,
        textStyle = style,
        lineLimits = lines,
        scrollState = scroll,
        cursorBrush = SolidColor(colors.accent),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        decorator = { field ->
            Box(propagateMinConstraints = true) {
                if (text.text.isEmpty() && ready) BasicText(hint, Modifier.clearAndSetSemantics {}, style.copy(color = colors.ink5))
                field()
            }
        },
    )
}

private class Tool(val icon: Int, val name: Int, val make: (Edited) -> Edited)

private val TOOLS = listOf(
    Tool(UmIcons.TypeBold, R.string.notes_bold) { toggleMark(it, "**") },
    Tool(UmIcons.TypeItalic, R.string.notes_italic) { toggleMark(it, "*") },
    Tool(UmIcons.TypeUnderline, R.string.notes_underline) { toggleMark(it, "++") },
    Tool(UmIcons.TypeStrike, R.string.notes_strike) { toggleMark(it, "~~") },
    Tool(UmIcons.Highlighter, R.string.notes_highlight) { toggleMark(it, "==") },
    Tool(UmIcons.CodeSlash, R.string.notes_code, ::toggleCode),
    Tool(UmIcons.Link45deg, R.string.notes_link) { it },
    Tool(UmIcons.TypeH1, R.string.notes_h1) { setKind(it, Kind.H1) },
    Tool(UmIcons.TypeH2, R.string.notes_h2) { setKind(it, Kind.H2) },
    Tool(UmIcons.TypeH3, R.string.notes_h3) { setKind(it, Kind.H3) },
    Tool(UmIcons.ListUl, R.string.notes_bullet) { setKind(it, Kind.Bullet) },
    Tool(UmIcons.ListOl, R.string.notes_number) { setKind(it, Kind.Number) },
    Tool(UmIcons.ListCheck, R.string.notes_check) { setKind(it, Kind.Check) },
    Tool(UmIcons.Quote, R.string.notes_quote) { setKind(it, Kind.Quote) },
)

/** The buttons for who does not type the signs: one row when it fits, else two even ones. */
@Composable
internal fun NoteTools(text: TextFieldState, history: NoteHistory, ready: Boolean, modifier: Modifier = Modifier) {
    var link by rememberSaveable { mutableStateOf(false) }
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val wide = maxWidth >= 48.dp * TOOLS.size
        FlowRow(
            Modifier.align(Alignment.Center),
            horizontalArrangement = Arrangement.Center,
            maxItemsInEachRow = if (wide) TOOLS.size else TOOLS.size / 2,
        ) {
            TOOLS.forEach { tool ->
                UmIconButton(
                    tool.icon,
                    stringResource(tool.name),
                    { if (tool.name == R.string.notes_link) link = true else text.change(history, tool.make) },
                    enabled = ready,
                )
            }
        }
    }
    if (link) LinkDialog(text, history) { link = false }
}

@Composable
private fun LinkDialog(text: TextFieldState, history: NoteHistory, close: () -> Unit) {
    val selected = remember { text.text.substring(text.selection.min, text.selection.max) }
    var address by rememberSaveable { mutableStateOf("") }
    var words by rememberSaveable { mutableStateOf(selected) }
    val url = cleanAddress(address)
    val addressName = stringResource(R.string.notes_address)
    val addressHint = stringResource(R.string.notes_address_hint)
    val textName = stringResource(R.string.notes_link_text)
    val textHint = stringResource(R.string.notes_link_text_hint)
    val wrong = stringResource(R.string.notes_address_wrong)
    val title = stringResource(R.string.notes_link_add)
    UmStepDialog(
        title = title,
        steps = listOf(
            UmStep(title, valid = url != null) {
                UmField(
                    address, { address = it }, addressName,
                    placeholder = addressHint,
                    error = wrong.takeIf { url == null && address.isNotBlank() },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                UmField(words, { words = it }, textName, placeholder = textHint)
            },
        ),
        onClose = close,
        icon = UmIcons.Link45deg,
        submit = stringResource(R.string.notes_link_save),
        onSubmit = {
            url?.let { text.change(history) { now -> addLink(now, it, words) } }
            close()
        },
    )
}
