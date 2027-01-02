package me.undistracted.widgets.core

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.Profile
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmOption
import me.undistracted.widgets.R
import me.undistracted.widgets.WidgetRegistry

private const val NEW = "\u0000new"

/** Fields of `binding.local` that point at something in one list. */
private val OF_ONE_LIST = setOf("index", "note")

private class PageState(
    val ws: Workspace,
    val profiles: List<Profile>,
    val row: BindingRow?,
    val instanceId: String,
    /** False once the list was removed. */
    val present: Boolean,
    val lists: List<Choice>,
    val style: String,
)

private suspend fun load(type: String, appWidgetId: Int?, source: SettingsSource): PageState? {
    val row = appWidgetId?.let { source.binding(it) }?.takeIf { it.type == type }
    val bound = row?.let { source.workspace(it.profileId) }
    val ws = bound ?: source.workspace(source.profile()) ?: return null
    val ids = Bindings.instances(ws, type)
    // The first widget's list is there before the extension adds it.
    val all = if (ids.isEmpty() && Bindings.present(ws, type, type)) listOf(type) else ids
    val instanceId = row?.takeIf { bound != null }?.instanceId
        ?: Bindings.choose(ws, type) ?: all.firstOrNull() ?: type
    val spec = WidgetRegistry.spec(type)
    val lists = all.mapIndexed { i, id -> Choice(id, "${i + 1}", spec?.summary(ws, id)) }
    return PageState(ws, source.profiles(), row, instanceId, Bindings.present(ws, type, instanceId), lists, source.style(ws))
}

/** Settings are written in the order they were chosen. */
private val Sets = Mutex()

/** One change of `binding.local` or of the binding at a time. */
private val Binds = Mutex()

private suspend fun rebind(source: SettingsSource, appWidgetId: Int, change: (BindingRow) -> BindingRow) = Binds.withLock {
    val row = source.binding(appWidgetId) ?: return@withLock
    val next = change(row)
    if (next != row) source.bind(next)
}

private fun BindingRow.localWithout(fields: Set<String>): String =
    if (local == AUTO.toString()) "{}" else JsonObject(key().local - fields).toString()

/**
 * The settings of one widget: its own rows, Color and the rows of this phone. [appWidgetId] is
 * `null` for a widget that is not placed. It takes the width it is given and the height of
 * its rows: the caller scrolls and pads. [openFeature] gets a feature id and an item.
 */
@Composable
fun WidgetSettingsPage(
    type: String,
    appWidgetId: Int?,
    source: SettingsSource,
    openFeature: (String, String?) -> Unit,
    changeStyle: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val spec = WidgetRegistry.spec(type) ?: return
    var tick by remember { mutableIntStateOf(0) }
    // The style may have been changed on another screen.
    LifecycleResumeEffect(Unit) {
        tick++
        onPauseOrDispose {}
    }
    val loaded by produceState<PageState?>(null, type, appWidgetId, source, tick) {
        value = load(type, appWidgetId, source)
    }
    val state = loaded ?: return
    val ws = state.ws
    LaunchedEffect(ws) { ws.regs.table("w/").collect { tick++ } }
    LaunchedEffect(ws) { ws.regs.table("s/").collect { tick++ } }

    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
        if (state.present) {
            key(ws.profileId, state.instanceId) {
                OwnRows(spec, state, appWidgetId, source, openFeature, changeStyle)
            }
            if (state.profiles.firstOrNull { it.id == ws.profileId }?.signedIn != null) {
                Text(stringResource(R.string.w_synced), style = UmTheme.type.caption)
            }
        }
        if (appWidgetId != null && state.row != null) {
            PhoneRows(spec, state, appWidgetId, source) { tick++ }
        }
    }
}

@Composable
private fun OwnRows(
    spec: WidgetSpec<*>,
    state: PageState,
    appWidgetId: Int?,
    source: SettingsSource,
    openFeature: (String, String?) -> Unit,
    changeStyle: () -> Unit,
) {
    val ws = state.ws
    val instanceId = state.instanceId
    val flow = remember { ws.settings.widget(instanceId) }
    val settings by produceState<JsonObject?>(null, flow) { flow.collect { value = it } }
    val stored = settings ?: return

    fun set(field: String, value: JsonElement) {
        SettingsWrites.launch {
            Sets.withLock {
                // What is there already is not written again.
                if (ws.settings.widget(instanceId).first()[field] == value) return@launch
                ws.settings.setWidget(instanceId, field, value)
            }
            source.changed()
        }
    }

    fun setLocal(field: String, value: JsonElement?) {
        val id = appWidgetId ?: return
        SettingsWrites.launch {
            rebind(source, id) { row ->
                val local = Json.parseToJsonElement(row.localWithout(setOf(field))) as JsonObject
                row.copy(local = JsonObject(if (value == null) local else local + (field to value)).toString())
            }
        }
    }

    val local = state.row?.key()?.local ?: JsonObject(emptyMap())
    spec.panel?.Rows(
        PanelScope(
            ws = ws,
            key = WidgetKey(spec.type, ws.profileId, instanceId, local),
            settings = stored,
            set = ::set,
            placed = state.row != null,
            setLocal = ::setLocal,
            openFeature = { item -> openFeature(spec.type, item) },
            now = source.now(),
            zone = source.zone(),
        ),
    )
    ColorRow(
        (stored["retroColor"] as? JsonPrimitive)?.content.orEmpty(),
        state.style == "retro",
        changeStyle,
    ) { set("retroColor", JsonPrimitive(it)) }
}

/** The rows of this phone, for a placed widget: Profile, which list and Hide. */
@Composable
private fun PhoneRows(spec: WidgetSpec<*>, state: PageState, appWidgetId: Int, source: SettingsSource, reload: () -> Unit) {
    val ws = state.ws
    val row = state.row ?: return
    val local = row.key().local
    // Set before a list is made, so a double tap makes one.
    val making = remember { mutableStateOf(false) }

    fun bind(change: suspend () -> Unit) {
        SettingsWrites.launch {
            change()
            reload()
        }
    }

    fun move(profileId: String, instanceId: String) = bind {
        rebind(source, appWidgetId) {
            it.copy(profileId = profileId, instanceId = instanceId, local = it.localWithout(OF_ONE_LIST))
        }
    }

    val hasProfile = state.profiles.size > 1
    // "Same settings as" has nothing to offer a widget without settings of its own until there are two.
    val hasLists = spec.sharesList || spec.panel != null && spec.type !in setOf("tasks", "pocket", "subscriptions", "quickAccess") || state.lists.size > 1
    if (!hasProfile && !hasLists && spec.hideLabel == null) return

    Text(
        stringResource(R.string.w_on_phone),
        Modifier.semantics { heading() },
        style = UmTheme.type.label,
    )
    if (hasProfile) {
        SelectRow(
            stringResource(R.string.w_profile),
            stringResource(R.string.w_profile_hint),
            state.profiles.map { UmOption(it.id, it.name) },
            ws.profileId,
        ) { id ->
            bind {
                val other = source.workspace(id) ?: return@bind
                val instance = Bindings.choose(other, spec.type)
                    ?: Bindings.instances(other, spec.type).firstOrNull() ?: spec.type
                rebind(source, appWidgetId) {
                    it.copy(profileId = id, instanceId = instance, local = it.localWithout(OF_ONE_LIST))
                }
            }
        }
    }
    if (hasLists) {
        val name = stringResource(WidgetRegistry.all.first { it.spec.type == spec.type }.title)
        val options = state.lists.map { list ->
            val numbered = if (state.lists.size == 1) name else "$name ${list.title}"
            UmOption(list.instanceId, listOfNotNull(numbered, list.summary).joinToString(" · "))
        }
        val new = stringResource(if (spec.sharesList) R.string.w_new_list else R.string.w_own_settings)
        SelectRow(
            stringResource(if (spec.sharesList) R.string.w_shows else R.string.w_same_as),
            stringResource(if (spec.sharesList) R.string.w_new_list_note else R.string.w_own_settings_note),
            options + UmOption(NEW, new),
            state.instanceId,
        ) { id ->
            if (id != NEW) {
                move(ws.profileId, id)
            } else if (!making.value) {
                making.value = true
                bind {
                    try {
                        val made = Bindings.newList(ws, spec.type, source.now())
                        rebind(source, appWidgetId) {
                            it.copy(profileId = ws.profileId, instanceId = made, local = it.localWithout(OF_ONE_LIST))
                        }
                    } finally {
                        making.value = false
                    }
                }
            }
        }
    }
    spec.hideLabel?.let { label ->
        ToggleRow(
            stringResource(label),
            stringResource(R.string.w_hide_hint),
            local["hide"] == JsonPrimitive(true),
        ) { on ->
            bind {
                rebind(source, appWidgetId) {
                    val kept = Json.parseToJsonElement(it.localWithout(setOf("hide"))) as JsonObject
                    it.copy(local = JsonObject(if (on) kept + ("hide" to JsonPrimitive(true)) else kept).toString())
                }
            }
        }
    }
}
