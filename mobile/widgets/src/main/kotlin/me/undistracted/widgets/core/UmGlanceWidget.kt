package me.undistracted.widgets.core

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.glance.GlanceId
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.provideContent
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.WidgetTheme

/** One placed widget: what it is and which record it shows. [local] holds choices of this phone only. */
data class WidgetKey(val type: String, val profileId: String, val instanceId: String, val local: JsonObject)

/** One of the 21 widgets. Its feature task fills it. */
interface WidgetSpec<D : Any> {
    val type: String
    val serializer: KSerializer<D>

    /** Only what the face shows: lists of [WIDGET_ROWS], texts of [WIDGET_TEXT]. */
    suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): D

    /** Emits when something [data] reads has changed. Settings, instances and the look are watched already. */
    fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit>

    /** When the face changes by itself, as at midnight. */
    suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long?

    /** Named states for pictures and the picker, "full" and "empty" first. */
    fun samples(): Map<String, D>

    /** Draws the whole widget, usually in a [WidgetCard]. No I/O and no state. */
    @Composable
    fun Face(data: D, box: FaceBox, theme: WidgetTheme)

    /** One line on an instance for the setup list, as "42 entries". */
    suspend fun summary(ws: Workspace, instanceId: String): String? = null

    /**
     * The words of a switch on the setup screen that hides what is private on this phone, `null`
     * for none. The choice is `local["hide"]` of [WidgetKey].
     */
    val hideLabel: Int? get() = null

    /** The own settings of this widget in [WidgetSettingsPage], `null` for none. */
    val panel: WidgetPanel? get() = null

    /** True when an instance holds a list: the phone row is "Shows", else "Same settings as". */
    val sharesList: Boolean get() = false
}

/** The widget a face is drawn for, which its actions need. `null` before it is set up. */
val LocalWidgetKey = compositionLocalOf<WidgetKey?> { null }

/** The id of the placed widget a face is drawn for. `null` in a preview, which takes no taps. */
val LocalAppWidgetId = compositionLocalOf<Int?> { null }

/** An empty slot: the feature task puts its own spec in its place. */
abstract class SlotSpec(override val type: String) : WidgetSpec<Unit> {
    override val serializer = Unit.serializer()
    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId) = Unit
    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = emptyFlow()
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null
    override fun samples(): Map<String, Unit> = emptyMap()

    @Composable
    override fun Face(data: Unit, box: FaceBox, theme: WidgetTheme) = WidgetCard(theme, box) {}
}

/** What a widget shows at one moment. */
@Composable
internal fun <D : Any> Drawing(spec: WidgetSpec<D>, appWidgetId: Int, drawn: Drawn) {
    val size = LocalSize.current
    val context = LocalContext.current
    val box = FaceBox(size.width, size.height, context.resources.configuration.fontScale)
    val theme = WidgetTheme(drawn.look, spec.type, drawn.retroColor, drawn.name)
    CompositionLocalProvider(LocalWidgetKey provides drawn.key, LocalAppWidgetId provides appWidgetId) {
        when (val state = drawn.state) {
            is DrawnState.Data -> {
                @Suppress("UNCHECKED_CAST")
                spec.Face(state.data as D, box, theme)
            }
            DrawnState.Gone -> States.Gone(box, theme, WidgetActions.configure(context, appWidgetId))
            DrawnState.Setup -> States.NeedsSetup(box, theme, WidgetActions.configure(context, appWidgetId))
        }
    }
}

/** Each type has its own class of this, which Glance tells them apart by. */
abstract class UmGlanceWidget(val spec: WidgetSpec<*>) : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        val drawn = WidgetPusher.of(context)?.open(appWidgetId, spec) ?: return
        provideContent {
            val now by drawn.collectAsState()
            Drawing(spec, appWidgetId, now)
        }
    }

    // The launcher's widget list, Android 15 and later. [PreviewSender] asks for it.
    override suspend fun providePreview(context: Context, widgetCategory: Int) {
        val look = WidgetPusher.of(context)?.chosenLook() ?: Look.of(null)
        provideContent { SampleFace(spec, look) }
    }

    // The widget left the home screen: its binding goes, never a record.
    override suspend fun onDelete(context: Context, glanceId: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(glanceId)
        WidgetPusher.of(context)?.removed(appWidgetId)
    }
}
