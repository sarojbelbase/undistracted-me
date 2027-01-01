package me.undistracted.widgets.core

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import me.undistracted.data.store.BindingRow
import me.undistracted.design.Look
import me.undistracted.widgets.WidgetRegistry
import me.undistracted.widgets.WidgetSlot

/** A widget that is on the home screen. */
data class Placed(val appWidgetId: Int, val type: String, val profileId: String, val instanceId: String)

/** What is on the home screen and how a widget gets there. */
object WidgetPins {
    private val reads = MutableStateFlow(0)
    private val last = MutableStateFlow<Placed?>(null)

    /**
     * The widget the launcher placed because [pin] asked for it, until [seen]. Its
     * [Placed.instanceId] is empty when there were several lists to choose from.
     */
    val pinned: StateFlow<Placed?> = last.asStateFlow()

    fun seen() {
        last.value = null
    }

    /** Read the home screen again, as on resume and when a binding changed. */
    fun refresh() = reads.update { it + 1 }

    /**
     * The widgets of the built types that the system knows and that have a binding. Some
     * launchers leave ids of a cancelled setup behind, and those are not counted.
     */
    fun placed(context: Context): Flow<List<Placed>> {
        val app = context.applicationContext
        return reads.map { read(app) }.flowOn(Dispatchers.IO)
    }

    private suspend fun read(context: Context): List<Placed> {
        val manager = AppWidgetManager.getInstance(context) ?: return emptyList()
        val ids = WidgetRegistry.all
            .filter { WidgetRegistry.isBuilt(context, it.spec.type) }
            .flatMap { slot -> manager.getAppWidgetIds(slot.provider(context)).map { it to slot.spec.type } }
        // Without a widget nothing is opened.
        if (ids.isEmpty()) return emptyList()
        val rows = WidgetPusher.of(context)?.bindings().orEmpty().associateBy { it.appWidgetId }
        return ids.mapNotNull { (id, type) ->
            rows[id]?.takeIf { it.type == type }?.let { Placed(id, type, it.profileId, it.instanceId) }
        }
    }

    /** False when the launcher cannot be asked to place a widget. */
    fun canPin(context: Context): Boolean =
        AppWidgetManager.getInstance(context)?.isRequestPinAppWidgetSupported == true

    /** Asks the launcher. False when it was not asked. */
    suspend fun pin(context: Context, type: String): Boolean = withContext(Dispatchers.Default) {
        val app = context.applicationContext
        val slot = slotOf(type)?.takeIf { WidgetRegistry.isBuilt(app, type) } ?: return@withContext false
        if (!canPin(app)) return@withContext false
        val pusher = WidgetPusher.of(app) ?: return@withContext false
        try {
            val profile = pusher.profile()
            val ws = pusher.workspace(profile)
            val instance = ws?.let { Bindings.choose(it, type) }
            val look = ws?.let { pusher.look(it) } ?: Look.of(null)
            val extras = Bundle()
            // A preview that cannot be made is no reason not to ask.
            runCatching { WidgetPreview.views(app, type, DpSize(250.dp, 180.dp), look) }.getOrNull()
                ?.let { extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, it) }
            AppWidgetManager.getInstance(app)
                .requestPinAppWidget(slot.provider(app), extras, callback(app, type, profile, instance))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Um", "widget $type not asked for: ${e.javaClass.name}")
            false
        }
    }

    /** What the launcher sends when it placed the widget. Mutable, as the system adds the widget id. */
    internal fun callback(context: Context, type: String, profile: String, instance: String?): PendingIntent {
        val intent = Intent(context, PinnedReceiver::class.java)
            .putExtra(PinnedReceiver.TYPE, type)
            .putExtra(PinnedReceiver.PROFILE, profile)
            .putExtra(PinnedReceiver.INSTANCE, instance)
            .putExtra(PinnedReceiver.LOCAL, "{}")
        val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        return PendingIntent.getBroadcast(context, type.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or mutable)
    }

    /** Binds the placed widget as it was asked for, when it is really ours and of that type. */
    internal suspend fun accept(context: Context, intent: Intent) {
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val type = intent.getStringExtra(PinnedReceiver.TYPE) ?: return
        val profile = intent.getStringExtra(PinnedReceiver.PROFILE) ?: return
        val slot = slotOf(type) ?: return
        val provider = AppWidgetManager.getInstance(context)?.getAppWidgetInfo(id)?.provider
        if (provider != slot.provider(context)) return
        val instance = intent.getStringExtra(PinnedReceiver.INSTANCE)
        // With several lists none is picked here: the widget says "Pick a list".
        if (instance != null) {
            val pusher = WidgetPusher.of(context) ?: return
            val ws = pusher.workspace(profile) ?: return
            if (!Bindings.present(ws, type, instance)) return
            pusher.bind(BindingRow(id, type, profile, instance, intent.getStringExtra(PinnedReceiver.LOCAL) ?: "{}"))
        }
        last.value = Placed(id, type, profile, instance.orEmpty())
        refresh()
    }

    private fun slotOf(type: String) = WidgetRegistry.all.firstOrNull { it.spec.type == type }

    private fun WidgetSlot.provider(context: Context) = ComponentName(context, receiver)
}
