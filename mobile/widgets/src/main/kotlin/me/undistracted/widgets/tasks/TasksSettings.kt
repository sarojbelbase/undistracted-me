package me.undistracted.widgets.tasks

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.res.stringResource
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.tasks.TasksData
import me.undistracted.design.ui.UmLocked
import me.undistracted.design.ui.UmOption
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.WidgetPanel

private const val BOTH = ""

/** Tasks has no settings that sync: only which of the two lists this phone shows. */
object TasksPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        if (!scope.placed) return
        val signedIn by produceState<Boolean?>(null, scope.ws) { value = TasksData.signedIn(scope.ws.profileId) }
        val label = stringResource(R.string.w_shows_tasks)
        UmLocked(signedIn == false, label, stringResource(R.string.w_tasks_google_locked)) {
            SegmentedRow(
                label,
                stringResource(R.string.w_hide_hint),
                listOf(
                    UmOption(BOTH, stringResource(R.string.w_tasks_both)),
                    UmOption("local", stringResource(R.string.w_tasks_local)),
                    UmOption("google", stringResource(R.string.w_tasks_google)),
                ),
                (scope.key.local[SOURCE] as? JsonPrimitive)?.content ?: BOTH,
            ) { scope.setLocal(SOURCE, if (it == BOTH) null else JsonPrimitive(it)) }
        }
    }
}
