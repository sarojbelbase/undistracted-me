package me.undistracted.widgets.core

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.BindingRow
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmToggle
import me.undistracted.widgets.R
import me.undistracted.widgets.WidgetRegistry

/** One list the widget can show. */
internal data class Choice(val instanceId: String, val title: String, val summary: String?)

/** The switch of [WidgetSpec.hideLabel] and what it does. */
internal class Hide(val label: String, val on: Boolean, val change: (Boolean) -> Unit)

/**
 * Which list a widget shows. It says nothing and closes when there is nothing to choose.
 * The launcher opens it, so it takes only ids of our own widgets and gives nothing back.
 */
class ConfigActivity : ComponentActivity() {
    private var done = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        setResult(Activity.RESULT_CANCELED, result)
        val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(appWidgetId)?.provider
        val spec = provider?.takeIf { it.packageName == packageName }?.let { WidgetRegistry.specOfReceiver(it.className) }
        val pusher = WidgetPusher.of(this)
        if (spec == null || pusher == null) {
            finish()
            return
        }
        lifecycleScope.launch {
            val old = pusher.binding(appWidgetId)?.takeIf { it.type == spec.type }
            val asked = old != null && old.local != AUTO.toString()
            val profileId = old?.profileId ?: pusher.profile()
            val ws = pusher.workspace(profileId) ?: pusher.profile().let { pusher.workspace(it) } ?: return@launch finish()

            var hide = old?.let { it.key().local["hide"] == JsonPrimitive(true) } == true

            // The choices of this phone, with the switch as it stands now.
            fun local(): String {
                val was = old?.takeIf { asked }?.key()?.local ?: JsonObject(emptyMap())
                if (spec.hideLabel == null) return was.toString()
                return JsonObject(if (hide) was + ("hide" to JsonPrimitive(true)) else was - "hide").toString()
            }

            fun choose(instance: suspend () -> String) {
                // Set before a list is made, so a double tap makes one.
                if (done) return
                done = true
                lifecycleScope.launch {
                    pusher.bind(BindingRow(appWidgetId, spec.type, ws.profileId, instance(), local()))
                    setResult(Activity.RESULT_OK, result)
                    finish()
                }
            }

            val only = Bindings.choose(ws, spec.type)
            if (!asked && only != null && spec.hideLabel == null) return@launch choose { only }
            val name = WidgetRegistry.title(this@ConfigActivity, spec.type)
            val ids = Bindings.instances(ws, spec.type)
            // The first widget's list is there before the extension adds it.
            val all = if (ids.isEmpty() && Bindings.present(ws, spec.type, spec.type)) listOf(spec.type) else ids
            val choices = all.mapIndexed { i, id ->
                Choice(id, if (all.size == 1) name else "$name ${i + 1}", spec.summary(ws, id))
            }
            val look = pusher.look(ws)
            setContentView(
                ComposeView(this@ConfigActivity).apply {
                    setContent {
                        UmTheme(look, look.mode == "dark") {
                            Setup(
                                name,
                                choices,
                                hide = spec.hideLabel?.let { label ->
                                    Hide(stringResource(label), hide) { on ->
                                        hide = on
                                        // A placed widget changes at once, so back keeps the choice.
                                        if (old != null) {
                                            lifecycleScope.launch {
                                                pusher.bind(old.copy(local = local()))
                                                setResult(Activity.RESULT_OK, result)
                                            }
                                        }
                                    }
                                },
                                pick = { id -> choose { id } },
                                new = { choose { Bindings.newList(ws, spec.type, pusher.now()) } },
                            )
                        }
                    }
                },
            )
        }
    }
}

@Composable
internal fun Setup(name: String, choices: List<Choice>, pick: (String) -> Unit, new: () -> Unit, hide: Hide? = null) {
    Column(
        Modifier.fillMaxSize().background(UmTheme.colors.pageBg).safeDrawingPadding()
            .verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(name, style = UmTheme.type.heading)
        Text(stringResource(R.string.w_config_line), style = UmTheme.type.caption)
        if (hide != null) {
            var on by remember { mutableStateOf(hide.on) }
            UmToggle(on, { on = it; hide.change(it) }, hide.label, Modifier.fillMaxWidth())
        }
        for (choice in choices) {
            UmRow(
                title = choice.title,
                modifier = Modifier.fillMaxWidth(),
                description = choice.summary,
                onClick = { pick(choice.instanceId) },
            )
        }
        UmButton(stringResource(R.string.w_new_list), new, Modifier.fillMaxWidth())
        Text(stringResource(R.string.w_new_list_note), style = UmTheme.type.caption)
    }
}
