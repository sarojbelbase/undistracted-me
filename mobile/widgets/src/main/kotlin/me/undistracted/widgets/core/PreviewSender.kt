package me.undistracted.widgets.core

import android.content.Context
import android.os.Build
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.core.content.edit
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import me.undistracted.design.Look
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.WidgetRegistry
import me.undistracted.widgets.WidgetSlot

private const val SENT = "widget_previews"
private const val HOUR = 3_600_000L

/**
 * The picture of each built widget in the launcher's widget list, Android 15 and later.
 * One is sent when the app was updated or the look changed, and not more than once an hour
 * for a widget, because the system limits it. One that was not taken is sent by a later call.
 */
class PreviewSender(
    context: Context,
    private val now: () -> Long = System::currentTimeMillis,
    private val publish: suspend (KClass<out GlanceAppWidgetReceiver>) -> Boolean = { set(context.applicationContext, it) },
) {
    private val context = context.applicationContext
    private val sent by lazy { this.context.getSharedPreferences(SENT, Context.MODE_PRIVATE) }
    private val lock = Mutex()

    /** [look] as it was chosen: "auto" stays, so that the picture follows the phone. */
    suspend fun send(look: Look) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
        lock.withLock {
            val signature = "${updated()}|$look"
            WidgetRegistry.all.filter { WidgetRegistry.isBuilt(context, it.spec.type) }.forEach { one(it, signature) }
        }
    }

    private suspend fun one(slot: WidgetSlot, signature: String) {
        val type = slot.spec.type
        if (sent.getString(type, null) == signature) return
        val time = now()
        val last = sent.getLong("$type.at", -HOUR)
        // A clock that was set back does not hold it for longer.
        if (time - last in 0 until HOUR) return
        sent.edit { putLong("$type.at", time) }
        try {
            if (publish(slot.receiver.kotlin)) sent.edit { putString(type, signature) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Um", "no picker preview of $type: ${e.javaClass.name}")
        }
    }

    private fun updated(): Long = context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime
}

private suspend fun set(context: Context, receiver: KClass<out GlanceAppWidgetReceiver>): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM &&
        GlanceAppWidgetManager(context).setWidgetPreviews(receiver) == GlanceAppWidgetManager.SET_WIDGET_PREVIEWS_RESULT_SUCCESS

/** The made up "full" face of [spec], as the widget lists show it. It takes no taps. */
@Composable
internal fun <D : Any> SampleFace(spec: WidgetSpec<D>, look: Look) {
    val data = spec.samples()["full"] ?: return
    val size = LocalSize.current
    val box = FaceBox(size.width, size.height, LocalContext.current.resources.configuration.fontScale)
    val key = WidgetKey(spec.type, "home", spec.type, JsonObject(emptyMap()))
    CompositionLocalProvider(LocalWidgetKey provides key, LocalAppWidgetId provides null) {
        spec.Face(prepared(spec, data).first, box, WidgetTheme(look, spec.type))
    }
}
