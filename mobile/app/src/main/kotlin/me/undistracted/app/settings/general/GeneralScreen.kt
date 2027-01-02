package me.undistracted.app.settings.general

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.app.Tab
import me.undistracted.app.graph
import me.undistracted.app.settings.accounts.SettingsPage
import me.undistracted.data.store.Workspace
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmToggle

/** [calendar] and [clock] as the extension stores them. [start] is of this phone. */
internal data class GeneralState(val calendar: String, val clock: String, val titleDates: Boolean, val start: Tab)

internal sealed interface GeneralAct {
    data class Calendar(val value: String) : GeneralAct
    data class Clock(val value: String) : GeneralAct
    data class TitleDates(val on: Boolean) : GeneralAct
    data class Start(val tab: Tab) : GeneralAct
}

private class Synced(val ws: Workspace, val calendar: String, val clock: String, val titleDates: Boolean)

private fun text(value: JsonElement?) = (value as? JsonPrimitive)?.content.orEmpty()

@OptIn(ExperimentalCoroutinesApi::class)
@Composable
internal fun GeneralRoute(back: () -> Unit) {
    val graph = LocalContext.current.graph
    val flow = remember {
        graph.workspace.flatMapLatest { ws ->
            combine(
                ws.settings.app("dateFormat", ::text),
                ws.settings.app("clockFormat", ::text),
                ws.settings.app("titleDates") { text(it) != "false" },
            ) { calendar, clock, titleDates -> Synced(ws, calendar, clock, titleDates) }
        }
    }
    val synced by flow.collectAsStateWithLifecycle(null)
    var start by remember { mutableStateOf(Tab.entries.firstOrNull { it.name == graph.look.start() } ?: Tab.Today) }
    val now = synced
    if (now == null) {
        // The way back is there while the records open.
        SettingsPage(R.string.general_title, back) {}
        return
    }
    GeneralScreen(
        GeneralState(now.calendar, now.clock, now.titleDates, start),
        act = { act ->
            fun write(key: String, value: JsonPrimitive) {
                graph.scope.launch {
                    now.ws.settings.setApp(key, value)
                    graph.widgetPusher.flush()
                }
            }
            when (act) {
                is GeneralAct.Calendar -> write("dateFormat", JsonPrimitive(act.value))
                is GeneralAct.Clock -> write("clockFormat", JsonPrimitive(act.value))
                is GeneralAct.TitleDates -> write("titleDates", JsonPrimitive(act.on))
                is GeneralAct.Start -> {
                    graph.look.saveStart(act.tab.name)
                    start = act.tab
                }
            }
        },
        back = back,
    )
}

@Composable
internal fun GeneralScreen(state: GeneralState, act: (GeneralAct) -> Unit, back: () -> Unit) {
    SettingsPage(R.string.general_title, back) {
        Choice(
            stringResource(R.string.general_calendar),
            stringResource(R.string.general_calendar_hint),
            listOf(
                UmOption("gregorian", stringResource(R.string.general_ad)),
                UmOption("bikramSambat", stringResource(R.string.general_bs)),
            ),
            state.calendar,
        ) { act(GeneralAct.Calendar(it)) }
        Choice(
            stringResource(R.string.general_clock),
            stringResource(R.string.general_clock_hint),
            listOf(
                UmOption("24h", stringResource(R.string.general_24h)),
                UmOption("12h", stringResource(R.string.general_12h)),
            ),
            state.clock,
        ) { act(GeneralAct.Clock(it)) }
        val names = stringResource(R.string.general_title_dates)
        UmRow(names, description = stringResource(R.string.general_title_dates_hint)) {
            UmToggle(state.titleDates, { act(GeneralAct.TitleDates(it)) }, names)
        }
        Choice(
            stringResource(R.string.general_start),
            stringResource(R.string.general_start_hint),
            listOf(
                UmOption(Tab.Today, stringResource(R.string.tab_today)),
                UmOption(Tab.Records, stringResource(R.string.tab_records)),
                UmOption(Tab.Widgets, stringResource(R.string.general_widget_place)),
            ),
            state.start,
        ) { act(GeneralAct.Start(it)) }
    }
}

@Composable
private fun <T> Choice(title: String, hint: String, options: List<UmOption<T>>, selected: T, pick: (T) -> Unit) {
    Column {
        UmRow(title, description = hint)
        UmSegmented(options, selected, pick, title)
    }
}
