package me.undistracted.widgets.occasions

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import me.undistracted.data.occasions.OccasionsData
import me.undistracted.data.occasions.contactDays
import me.undistracted.data.occasions.occasions
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmRow
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.dayLabel
import me.undistracted.model.occasions.occasionTitle
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SettingsWrites
import me.undistracted.widgets.core.WidgetActions
import me.undistracted.widgets.core.WidgetPanel

/** Where the people come from: Google Contacts and the ones added by hand (`bd`). */
object OccasionsPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val context = LocalContext.current
        val repo = scope.ws.occasions
        val own by produceState<List<Occasion>?>(null, repo) { repo.all.collect { value = it } }
        val contacts by produceState<Int?>(null, scope.ws) { scope.ws.contactDays().collect { value = it.size } }
        var removed by remember { mutableStateOf<Occasion?>(null) }
        LaunchedEffect(scope.ws) { withContext(Dispatchers.IO) { OccasionsData.refreshIfDue(scope.ws) } }

        // The add and edit dialog is the app's.
        fun dialog(id: String?) = context.startActivity(
            WidgetActions.intent(context, "me.undistracted.app.DIALOG", "occasions", scope.key, id),
        )

        UmRow(
            stringResource(R.string.w_occasions_contacts),
            description = contacts?.takeIf { it > 0 }?.let { stringResource(R.string.w_occasions_contacts_count, it) }
                ?: stringResource(R.string.w_occasions_contacts_hint),
            icon = UmIcons.PersonHeart,
            onClick = {
                context.startActivity(WidgetActions.intent(context, WidgetActions.OPEN, "accounts", scope.key, null))
            },
        )
        val days = own ?: return
        Column(Modifier.fillMaxWidth()) {
            UmRow(
                stringResource(R.string.w_occasions_own),
                description = if (days.isEmpty()) stringResource(R.string.w_occasions_own_empty) else null,
                trailing = {
                    UmButton(
                        stringResource(R.string.w_occasions_add_short),
                        { dialog(null) },
                        kind = UmButtonKind.Primary,
                        size = UmButtonSize.Sm,
                    )
                },
            )
            for (day in days.sortedWith(compareBy({ it.month }, { it.day }))) {
                val title = occasionTitle(day.name, day.type, day.source)
                UmRow(
                    title,
                    description = dayLabel(day.month, day.day),
                    onClick = { dialog(day.id) },
                    trailing = {
                        UmIconButton(
                            UmIcons.Trash3Fill,
                            stringResource(R.string.w_occasions_remove, title),
                            { SettingsWrites.launch { removed = repo.remove(day.id) } },
                        )
                    },
                )
            }
            removed?.let { gone ->
                UmRow(
                    stringResource(R.string.w_occasions_removed, occasionTitle(gone.name, gone.type, gone.source)),
                    trailing = {
                        UmButton(
                            stringResource(R.string.w_occasions_undo),
                            {
                                removed = null
                                SettingsWrites.launch { repo.restore(gone) }
                            },
                            kind = UmButtonKind.Ghost,
                            size = UmButtonSize.Sm,
                        )
                    },
                )
            }
        }
    }
}
