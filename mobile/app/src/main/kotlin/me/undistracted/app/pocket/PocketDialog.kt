package me.undistracted.app.pocket

import android.content.ClipboardManager
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.pocket.pocket
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmChip
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.model.pocket.FOLDER_COLORS
import me.undistracted.model.pocket.KINDS
import me.undistracted.model.pocket.MAX_FOLDER_NAME_LENGTH
import me.undistracted.model.pocket.MAX_TEXT_LENGTH
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.model.pocket.PocketItem
import me.undistracted.model.pocket.classifyKind
import me.undistracted.model.pocket.folderNameTaken
import me.undistracted.model.pocket.nextFolderColor

/** A character counter appears past this. */
private const val COUNTER_FROM = 15_000

/** Save something new ([itemId] null), or say where a save goes and what it is. */
@Composable
internal fun PocketDialog(ws: Workspace, itemId: String?, close: () -> Unit) {
    if (itemId == null) AddDialog(ws, close) else EditDialog(ws, itemId, close)
}

/** What the add dialog starts from. */
private class Start(val folders: List<PocketFolder>, val folder: String)

@Composable
private fun AddDialog(ws: Workspace, close: () -> Unit) {
    val context = LocalContext.current
    val graph = context.graph
    val scope = rememberCoroutineScope()
    val start by produceState<Start?>(null, ws) {
        value = Start(ws.pocket.folders.first(), ws.pocket.defaultFolder().orEmpty())
    }
    var text by rememberSaveable { mutableStateOf("") }
    // Null until something is picked: the default folder.
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    // Not saved: after a rotation nothing would ever set it back.
    var busy by remember { mutableStateOf(false) }
    var failed by rememberSaveable { mutableStateOf(false) }
    val loaded = start ?: return
    val folder = picked ?: loaded.folder
    val label = stringResource(R.string.pocket_text)
    val folderLabel = stringResource(R.string.pocket_folder)
    val none = stringResource(R.string.pocket_folder_none)
    val ready = text.isNotBlank()

    UmStepDialog(
        title = stringResource(R.string.pocket_add),
        subtitle = stringResource(R.string.pocket_dialog_subtitle),
        icon = UmIcons.PocketIcon,
        steps = listOf(
            UmStep(label, valid = ready) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    UmField(
                        text,
                        { text = it.take(MAX_TEXT_LENGTH + 1) },
                        label,
                        placeholder = stringResource(R.string.pocket_text_hint),
                        singleLine = false,
                        minLines = 5,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                    )
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        val words = when {
                            text.length > COUNTER_FROM -> stringResource(R.string.pocket_counter, text.length, MAX_TEXT_LENGTH)
                            !ready -> ""
                            else -> stringResource(savedAs(classifyKind(text)))
                        }
                        BasicText(words, Modifier.weight(1f), UmTheme.type.rowMeta)
                        // The clipboard is read on this tap and at no other time.
                        UmButton(
                            stringResource(R.string.pocket_paste),
                            {
                                val clip = context.getSystemService(ClipboardManager::class.java).primaryClip
                                val got = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)
                                // One past the limit shows that there was more. Without a cap the
                                // saved state grows until the system ends the app.
                                if (!got.isNullOrEmpty()) text += got.take((MAX_TEXT_LENGTH + 1 - text.length).coerceAtLeast(0))
                            },
                            kind = UmButtonKind.Soft,
                            size = UmButtonSize.Sm,
                        )
                    }
                }
                if (loaded.folders.isNotEmpty()) {
                    UmSection(folderLabel) {
                        UmSelect(
                            listOf(UmOption("", none)) + loaded.folders.map { UmOption(it.id, it.name) },
                            folder,
                            { picked = it },
                            folderLabel,
                        )
                    }
                }
            },
        ),
        onClose = close,
        submit = stringResource(R.string.pocket_save),
        onSubmit = {
            if (!busy) {
                busy = true
                // Outlives the dialog, so a save is never cut in half.
                val done = graph.scope.async {
                    ws.pocket.save(text, graph.now(), newId(), folderId = folder.ifEmpty { null })
                }
                scope.launch {
                    try {
                        done.await()
                        close()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        busy = false
                        failed = true
                    }
                }
            }
        },
        dirty = ready,
        busy = busy,
        error = if (failed) stringResource(R.string.pocket_failed) else null,
    )
}

@StringRes
private fun savedAs(kind: String): Int = when (kind) {
    "link" -> R.string.pocket_as_link
    "code" -> R.string.pocket_as_code
    else -> R.string.pocket_as_text
}

@StringRes
internal fun kindName(kind: String): Int = when (kind) {
    "link" -> R.string.pocket_link
    "code" -> R.string.pocket_code
    "paragraph" -> R.string.pocket_paragraph
    else -> R.string.pocket_sentence
}

private class Opened(val item: PocketItem, val folders: List<PocketFolder>)

@Composable
private fun EditDialog(ws: Workspace, itemId: String, close: () -> Unit) {
    val context = LocalContext.current
    val graph = context.graph
    val scope = rememberCoroutineScope()
    val opened by produceState<Opened?>(null, ws, itemId) {
        val item = ws.pocket.liveNow().firstOrNull { it.id == itemId }
        if (item == null) close() else value = Opened(item, ws.pocket.folders.first())
    }
    val loaded = opened ?: return
    val item = loaded.item
    var kind by rememberSaveable { mutableStateOf(item.kind) }
    var chosen by rememberSaveable { mutableStateOf(item.folderIds) }
    var name by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var failed by rememberSaveable { mutableStateOf(false) }
    val typeLabel = stringResource(R.string.pocket_type)
    val folders = stringResource(R.string.pocket_folders)
    val taken = folderNameTaken(loaded.folders, name)

    UmStepDialog(
        title = stringResource(R.string.pocket_edit),
        subtitle = stringResource(R.string.pocket_edit_subtitle),
        icon = UmIcons.PocketIcon,
        steps = listOf(
            UmStep(folders, valid = !taken) {
                BasicText(
                    item.title.ifEmpty { item.text.take(300) },
                    style = if (item.kind == "code") UmTheme.type.mono else UmTheme.type.body,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
                if (loaded.folders.isNotEmpty()) {
                    UmSection(folders) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            for (folder in loaded.folders) {
                                val on = folder.id in chosen
                                UmChip(folder.name, selected = on, onClick = {
                                    chosen = if (on) chosen - folder.id else chosen + folder.id
                                })
                            }
                        }
                    }
                }
                UmField(
                    name,
                    { name = it.take(MAX_FOLDER_NAME_LENGTH) },
                    stringResource(R.string.pocket_folder_new),
                    placeholder = stringResource(R.string.pocket_folder_name),
                    error = if (taken) stringResource(R.string.pocket_folder_taken) else null,
                )
                // A link stays a link: the extension offers the types to text only.
                if (item.kind != "link") {
                    UmSection(typeLabel) {
                        UmSegmented(
                            KINDS.filter { it != "link" }.map { UmOption(it, stringResource(kindName(it))) },
                            kind,
                            { kind = it },
                            typeLabel,
                        )
                    }
                }
            },
        ),
        onClose = close,
        submit = stringResource(R.string.pocket_save),
        onSubmit = {
            if (!busy) {
                busy = true
                val done = graph.scope.async {
                    val now = graph.now()
                    var ids = chosen
                    if (name.isNotBlank()) ids = ids + makeFolder(ws, name, null, now).id
                    ws.pocket.change(itemId, kind, ids, now)
                }
                scope.launch {
                    try {
                        done.await()
                        close()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        busy = false
                        failed = true
                    }
                }
            }
        },
        dirty = kind != item.kind || chosen != item.folderIds || name.isNotEmpty(),
        busy = busy,
        error = if (failed) stringResource(R.string.pocket_failed) else null,
    )
}

private suspend fun makeFolder(ws: Workspace, name: String, color: String?, now: Long): PocketFolder {
    val all = ws.pocket.snapshot().folders
    val folder = PocketFolder(
        id = newId(),
        name = name.trim().take(MAX_FOLDER_NAME_LENGTH),
        color = color ?: nextFolderColor(all),
        order = (all.maxOfOrNull { it.order } ?: -1L) + 1,
        createdAt = now,
        updatedAt = now,
        deletedAt = null,
        json = JsonObject(emptyMap()),
    )
    ws.pocket.saveFolder(folder)
    return folder
}

private class OpenedFolder(val all: List<PocketFolder>, val folder: PocketFolder?)

/** A new folder ([id] null) or the name and color of one. */
@Composable
internal fun FolderDialog(ws: Workspace, id: String?, close: () -> Unit) {
    val context = LocalContext.current
    val graph = context.graph
    val scope = rememberCoroutineScope()
    val opened by produceState<OpenedFolder?>(null, ws, id) {
        val all = ws.pocket.folders.first()
        val folder = all.firstOrNull { it.id == id }
        if (id != null && folder == null) close() else value = OpenedFolder(all, folder)
    }
    val loaded = opened ?: return
    val old = loaded.folder
    val first = old?.color ?: nextFolderColor(loaded.all)
    var name by rememberSaveable { mutableStateOf(old?.name.orEmpty()) }
    var color by rememberSaveable { mutableStateOf(first) }
    var busy by remember { mutableStateOf(false) }
    var failed by rememberSaveable { mutableStateOf(false) }
    val taken = folderNameTaken(loaded.all, name, old?.id)
    val label = stringResource(R.string.pocket_folder_name)

    UmStepDialog(
        title = stringResource(if (old == null) R.string.pocket_folder_new else R.string.pocket_folder_edit),
        subtitle = stringResource(if (old == null) R.string.pocket_folder_new_subtitle else R.string.pocket_folder_edit_subtitle),
        icon = UmIcons.Folder2,
        steps = listOf(
            UmStep(label, valid = name.isNotBlank() && !taken) {
                UmField(
                    name,
                    { name = it.take(MAX_FOLDER_NAME_LENGTH) },
                    label,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                    error = if (taken) stringResource(R.string.pocket_folder_taken) else null,
                )
                Swatches(color) { color = it }
            },
        ),
        onClose = close,
        submit = stringResource(R.string.pocket_save),
        onSubmit = {
            if (!busy) {
                busy = true
                val done = graph.scope.async {
                    val now = graph.now()
                    if (old == null) {
                        makeFolder(ws, name, color, now)
                    } else if (name.trim() != old.name || color != old.color) {
                        ws.pocket.saveFolder(old.copy(name = name.trim(), color = color, updatedAt = now))
                    }
                }
                scope.launch {
                    try {
                        done.await()
                        close()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        busy = false
                        failed = true
                    }
                }
            }
        },
        dirty = name != old?.name.orEmpty() || color != first,
        busy = busy,
        error = if (failed) stringResource(R.string.pocket_failed) else null,
    )
}

private fun swatch(color: String): Pair<Int, Int> = when (color) {
    "blue" -> R.color.pocket_blue to R.string.pocket_color_blue
    "mint" -> R.color.pocket_mint to R.string.pocket_color_mint
    "amber" -> R.color.pocket_amber to R.string.pocket_color_amber
    "rose" -> R.color.pocket_rose to R.string.pocket_color_rose
    "violet" -> R.color.pocket_violet to R.string.pocket_color_violet
    else -> R.color.pocket_slate to R.string.pocket_color_slate
}

@Composable
private fun Swatches(picked: String, pick: (String) -> Unit) {
    val colors = UmTheme.colors
    UmSection(stringResource(R.string.pocket_folder_color)) {
        Row(Modifier.fillMaxWidth().selectableGroup(), Arrangement.SpaceBetween) {
            for (color in FOLDER_COLORS) {
                val (value, words) = swatch(color)
                val name = stringResource(words)
                val on = color == picked
                Box(
                    Modifier
                        .size(48.dp)
                        .selectable(on, role = Role.RadioButton) { pick(color) }
                        .semantics { contentDescription = name },
                    Alignment.Center,
                ) {
                    Box(
                        Modifier.size(32.dp).border(2.dp, if (on) colors.pick else Color.Transparent, CircleShape),
                        Alignment.Center,
                    ) {
                        Box(Modifier.size(22.dp).background(colors.mono(colorResource(value)), CircleShape))
                    }
                }
            }
        }
    }
}
