package me.undistracted.widgets.core

import android.content.Context
import android.content.res.Configuration
import android.util.Log
import android.util.LruCache
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.glance.GlanceId
import androidx.glance.LocalContext as GlanceContext
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.WidgetTheme
import me.undistracted.model.look.computeAutoMode
import me.undistracted.sync.Paths
import me.undistracted.widgets.WidgetRegistry

/** A face drawn outside the home screen. */
object WidgetPreview {
    private val made = LruCache<String, RemoteViews>(30)

    // A screen full of cards must not take every core.
    private val lanes = Dispatchers.Default.limitedParallelism(2)

    /**
     * `null` when the widget is not built. With a [key] the face shows the real data and
     * settings of that instance, else the made up [sample].
     */
    suspend fun views(
        context: Context,
        type: String,
        size: DpSize,
        look: Look,
        sample: String = "full",
        key: WidgetKey? = null,
    ): RemoteViews? = withContext(lanes) {
        val spec = WidgetRegistry.spec(type)?.takeIf { WidgetRegistry.isBuilt(context, type) } ?: return@withContext null
        val resolved = if (look.mode != "auto") look else {
            look.copy(mode = computeAutoMode(System.currentTimeMillis(), ZoneId.systemDefault()))
        }
        val drawn = context.forLook(resolved)
        // Real data changes, so only the made up faces are kept.
        val kept = if (key != null) null else drawn.resources.configuration.let {
            "$type|$size|$resolved|$sample|${it.fontScale}|${it.densityDpi}|${it.locales}|${it.uiMode}"
        }
        kept?.let { made.get(it) }?.let { return@withContext it }
        draw(drawn, spec, size, resolved, sample, key)?.also { views -> kept?.let { made.put(it, views) } }
    }

    private suspend fun <D : Any> draw(
        context: Context,
        spec: WidgetSpec<D>,
        size: DpSize,
        look: Look,
        sample: String,
        key: WidgetKey?,
    ): RemoteViews? {
        val pusher = WidgetPusher.of(context)
        val ws: Workspace? = key?.let { pusher?.workspace(it.profileId) }
        val data = if (ws != null && pusher != null) {
            spec.data(ws, key, pusher.now(), pusher.zone())
        } else {
            spec.samples().let { it[sample] ?: it.values.firstOrNull() } ?: return null
        }
        val settings = if (ws != null) ws.settings.widget(key.instanceId).first() else JsonObject(emptyMap())
        fun setting(field: String) = (settings[field] as? JsonPrimitive)?.content
        val theme = WidgetTheme(look, spec.type, setting("retroColor"), setting("url").takeIf { spec.type == "bookmark" })
        val cut = prepared(spec, data).first
        val own = key ?: WidgetKey(spec.type, "home", spec.type, JsonObject(emptyMap()))
        // No error card: a face that fails shows the icon instead.
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
                val box = FaceBox(size.width, size.height, GlanceContext.current.resources.configuration.fontScale)
                CompositionLocalProvider(LocalWidgetKey provides own, LocalAppWidgetId provides null) {
                    spec.Face(cut, box, theme)
                }
            }
        }
        return widget.compose(context, size = size)
    }
}

/** This context with the night mode that fits [look], so that day and night colors come out right. */
private fun Context.forLook(look: Look): Context {
    val night = when (look.mode) {
        "dark" -> Configuration.UI_MODE_NIGHT_YES
        "light" -> Configuration.UI_MODE_NIGHT_NO
        else -> return this
    }
    val config = Configuration(resources.configuration)
    config.uiMode = (config.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or night
    return createConfigurationContext(config)
}

private const val LOADING = "um-preview-loading"

/** The tag of a [WidgetPreviewBox] that still waits for its face. */
const val PREVIEW_LOADING_TAG = LOADING

private sealed interface Face {
    class Ready(val views: RemoteViews) : Face
    data object Failed : Face
}

/**
 * [WidgetPreview.views] at the size [modifier] gives, with touch turned off. The size must
 * be bounded. When the face cannot be made, [icon] stands in its place.
 */
@Composable
fun WidgetPreviewBox(
    type: String,
    look: Look,
    modifier: Modifier = Modifier,
    key: WidgetKey? = null,
    @DrawableRes icon: Int = UmIcons.GridFill,
) {
    val context = LocalContext.current
    val configuration = LocalConfiguration.current
    val changes = changesOf(key)
    BoxWithConstraints(modifier) {
        val size = DpSize(maxWidth, maxHeight)
        // The old face stays while the next one is made.
        val face by produceState<Face?>(null, type, look, size, key, changes, configuration) {
            value = try {
                WidgetPreview.views(context.applicationContext, type, size, look, key = key)?.let { Face.Ready(it) }
                    ?: Face.Failed
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Um", "no preview of $type: ${e.javaClass.name}")
                Face.Failed
            }
        }
        var broken by remember(face) { mutableStateOf(false) }
        val ready = (face as? Face.Ready)?.takeUnless { broken }
        Box(
            Modifier.fillMaxSize().clearAndSetSemantics { testTag = if (face == null) LOADING else "um-preview-$type" },
            Alignment.Center,
        ) {
            when {
                face == null -> Box(Modifier.fillMaxSize().background(UmTheme.colors.surface, RoundedCornerShape(16.dp)))
                ready == null -> Image(
                    painterResource(icon), null, Modifier.size(32.dp), colorFilter = ColorFilter.tint(UmTheme.colors.ink4),
                )
                else -> AndroidView(
                    factory = { Frozen(it) },
                    modifier = Modifier.fillMaxSize(),
                    onReset = { it.clear() },
                    update = { if (!it.show(ready.views, look)) broken = true },
                )
            }
        }
    }
}

/** A number that grows when what a face of [key] reads from the settings has changed. */
@Composable
private fun changesOf(key: WidgetKey?): Int {
    val context = LocalContext.current
    var changes by remember(key) { mutableIntStateOf(0) }
    LaunchedEffect(key) {
        if (key == null) return@LaunchedEffect
        val ws = withContext(Dispatchers.IO) { WidgetPusher.of(context)?.workspace(key.profileId) } ?: return@LaunchedEffect
        merge(ws.regs.table(Paths.of("ws", key.instanceId) + "/"), ws.regs.table("s/")).collect { changes++ }
    }
    return changes
}

/** Holds the applied views of a face. It is a picture: no touch, no focus and nothing for TalkBack. */
private class Frozen(context: Context) : FrameLayout(context) {
    private var shown: RemoteViews? = null

    init {
        descendantFocusability = ViewGroup.FOCUS_BLOCK_DESCENDANTS
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean = false

    fun clear() {
        shown = null
        removeAllViews()
    }

    /** False when the views cannot be applied. */
    fun show(views: RemoteViews, look: Look): Boolean {
        if (shown === views) return true
        clear()
        return try {
            val themed = context.applicationContext.forLook(look)
            addView(views.apply(themed, this), LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
            shown = views
            true
        } catch (e: Exception) {
            Log.w("Um", "preview not shown: ${e.javaClass.name}")
            false
        }
    }
}
