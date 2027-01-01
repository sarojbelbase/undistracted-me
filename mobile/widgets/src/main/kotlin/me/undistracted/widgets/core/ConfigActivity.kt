package me.undistracted.widgets.core

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import me.undistracted.data.store.BindingRow
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.widgets.R
import me.undistracted.widgets.WidgetRegistry

/** One list the widget can show. */
internal data class Choice(val instanceId: String, val title: String, val summary: String?)

/** Holds the binding of a widget that is not set up, until the button: back writes none. */
private class Draft(private val real: SettingsSource, var row: BindingRow) : SettingsSource by real {
    override suspend fun binding(appWidgetId: Int) =
        if (appWidgetId == row.appWidgetId) row else real.binding(appWidgetId)

    override suspend fun bind(row: BindingRow) {
        if (row.appWidgetId == this.row.appWidgetId) this.row = row else real.bind(row)
    }

    // Delegation would skip the overrides of these two.
    override suspend fun style(ws: me.undistracted.data.store.Workspace) = real.style(ws)
    override suspend fun changed() = real.changed()
}

/**
 * The settings of one placed widget, which the launcher and a tap on a widget open. The launcher
 * opens it, so it takes only ids of our own widgets and gives nothing back.
 */
class ConfigActivity : ComponentActivity() {
    private var done = false
    private var look by mutableStateOf<Look?>(null)
    private var shown: (suspend () -> Look)? = null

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
        // The launcher names the action, a tap on our own widget does not.
        val fromLauncher = intent.action == AppWidgetManager.ACTION_APPWIDGET_CONFIGURE
        lifecycleScope.launch {
            val old = pusher.binding(appWidgetId)?.takeIf { it.type == spec.type }
            // Before Android 12 the launcher asks at once, and the widget may be drawn by then.
            val first = fromLauncher &&
                (old == null || Build.VERSION.SDK_INT < 31 && old.local == AUTO.toString())
            val bound = old?.let { pusher.workspace(it.profileId) }
            val ws = bound ?: pusher.workspace(pusher.profile()) ?: return@launch finish()

            if (first && Build.VERSION.SDK_INT < 31 && spec.hideLabel == null) {
                val only = Bindings.choose(ws, spec.type)
                if (only != null) {
                    pusher.bind(BindingRow(appWidgetId, spec.type, ws.profileId, only, "{}"))
                    setResult(Activity.RESULT_OK, result)
                    finish()
                    return@launch
                }
            }

            val draft = if (!first && bound != null) {
                null
            } else {
                val instance = old?.instanceId?.takeIf { bound != null }
                    ?: Bindings.choose(ws, spec.type)
                    ?: Bindings.instances(ws, spec.type).firstOrNull() ?: spec.type
                Draft(pusher, BindingRow(appWidgetId, spec.type, ws.profileId, instance, "{}"))
            }
            val source: SettingsSource = draft ?: pusher
            shown = { pusher.look(ws) }
            look = pusher.look(ws)

            fun close() {
                if (done) return
                done = true
                lifecycleScope.launch {
                    if (draft != null) pusher.bind(draft.row) else pusher.flush()
                    setResult(Activity.RESULT_OK, result)
                    finish()
                }
            }

            fun openApp(feature: String, item: String?) {
                val row = draft?.row ?: old
                val key = WidgetKey(spec.type, row?.profileId ?: ws.profileId, row?.instanceId ?: spec.type, kotlinx.serialization.json.JsonObject(emptyMap()))
                startActivity(WidgetActions.intent(this@ConfigActivity, WidgetActions.OPEN, feature, key, item))
            }

            setContentView(
                ComposeView(this@ConfigActivity).apply {
                    setContent {
                        val now = look ?: return@setContent
                        UmTheme(now, now.mode == "dark") {
                            Setup(
                                WidgetRegistry.title(this@ConfigActivity, spec.type),
                                iconOf(spec.type),
                                stringResource(if (first) R.string.w_config_add else R.string.w_config_done),
                                ::close,
                            ) {
                                WidgetSettingsPage(
                                    spec.type,
                                    appWidgetId,
                                    source,
                                    openFeature = ::openApp,
                                    changeStyle = { openApp("appearance", null) },
                                )
                            }
                        }
                    }
                },
            )
        }
    }

    // "Change style" may have been used.
    override fun onResume() {
        super.onResume()
        val again = shown ?: return
        lifecycleScope.launch { look = again() }
    }
}

/** The icon of a widget, as in app/widgets/widgetIcons.js. */
@DrawableRes
private fun iconOf(type: String): Int = when (type) {
    "clock" -> UmIcons.ClockFill
    "dateToday" -> UmIcons.CalendarDateFill
    "progress" -> UmIcons.BarChartFill
    "countdown" -> UmIcons.HourglassSplit
    "events" -> UmIcons.CalendarEventFill
    "calendar" -> UmIcons.Calendar3
    "pomodoro" -> UmIcons.StopwatchFill
    "notes" -> UmIcons.StickyFill
    "weather" -> UmIcons.CloudSunFill
    "bookmark" -> UmIcons.BookmarkStarFill
    "quickAccess" -> UmIcons.Grid3x3GapFill
    "media" -> UmIcons.MediaIcon
    "stock" -> UmIcons.GraphUpArrow
    "occasions" -> UmIcons.BalloonFill
    "dailys" -> UmIcons.ChatLeftQuoteFill
    "rss" -> UmIcons.Rss
    "expense" -> UmIcons.WalletFill
    "pocket" -> UmIcons.PocketIcon
    "tasks" -> UmIcons.CheckCircleFill
    "watcher" -> UmIcons.WatcherIcon
    "subscriptions" -> UmIcons.CreditCard2FrontFill
    else -> UmIcons.GridFill
}

/** The widget's icon and name, its settings and one button. */
@Composable
internal fun Setup(
    name: String,
    @DrawableRes icon: Int,
    button: String,
    press: () -> Unit,
    page: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxSize().background(UmTheme.colors.pageBg).safeDrawingPadding()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            Arrangement.spacedBy(10.dp),
            Alignment.CenterVertically,
        ) {
            Image(painterResource(icon), null, Modifier.size(20.dp), colorFilter = ColorFilter.tint(UmTheme.colors.accent))
            Text(name, Modifier.semantics { heading() }, style = UmTheme.type.heading)
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)) { page() }
        UmButton(button, press, Modifier.fillMaxWidth().padding(16.dp), kind = UmButtonKind.Primary)
    }
}
