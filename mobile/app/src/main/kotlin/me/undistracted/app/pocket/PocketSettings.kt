package me.undistracted.app.pocket

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSelect
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.UmToggle

private fun size(bytes: Int): String = if (bytes < 1024) "$bytes B" else "${(bytes + 512) / 1024} KB"

/** The settings of the extension's Pocket. It saves as you go. */
@Composable
internal fun PocketSettingsDialog(state: PocketState, act: (PocketAct) -> Unit, close: () -> Unit) {
    val title = stringResource(R.string.pocket_settings)
    val folderLabel = stringResource(R.string.pocket_default_folder)
    val wrapLabel = stringResource(R.string.pocket_wrap)
    val none = stringResource(R.string.pocket_folder_none)
    UmStepDialog(
        title = title,
        icon = UmIcons.PocketIcon,
        steps = listOf(
            UmStep(title) {
                if (state.folders.isNotEmpty()) {
                    UmSection(folderLabel) {
                        BasicText(stringResource(R.string.pocket_default_folder_text), style = UmTheme.type.rowMeta)
                        UmSelect(
                            listOf(UmOption("", none)) + state.folders.map { UmOption(it.id, it.name) },
                            state.defaultFolder?.takeIf { id -> state.folders.any { it.id == id } }.orEmpty(),
                            { act(PocketAct.DefaultFolder(it.ifEmpty { null })) },
                            folderLabel,
                        )
                    }
                }
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        BasicText(wrapLabel, style = UmTheme.type.rowTitle)
                        BasicText(stringResource(R.string.pocket_wrap_text), style = UmTheme.type.rowMeta)
                    }
                    UmToggle(state.wrapCode, { act(PocketAct.Wrap(it)) }, wrapLabel)
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    UmButton(stringResource(R.string.pocket_import), { act(PocketAct.Import) }, size = UmButtonSize.Sm)
                    UmButton(stringResource(R.string.pocket_export), { act(PocketAct.Export) }, size = UmButtonSize.Sm)
                    if (state.items.isEmpty()) {
                        UmButton(
                            stringResource(R.string.pocket_example),
                            { act(PocketAct.Example) },
                            kind = UmButtonKind.Ghost,
                            size = UmButtonSize.Sm,
                        )
                    } else {
                        UmButton(
                            stringResource(R.string.pocket_clear),
                            { act(PocketAct.DeleteAll) },
                            kind = UmButtonKind.Danger,
                            size = UmButtonSize.Sm,
                        )
                    }
                }
                val bytes = state.items.sumOf { it.json.toString().length } + state.folders.sumOf { it.json.toString().length }
                BasicText(
                    pluralStringResource(R.plurals.pocket_size, state.items.size, state.items.size, size(bytes)),
                    style = UmTheme.type.caption,
                )
            },
        ),
        onClose = close,
    )
}
