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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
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
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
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

    // A card that scrolls back takes the views it had, so nothing is built or applied again.
    private val applied = LruCache<RemoteViews, View>(24)
    private val shown = LruCache<String, Ready>(24)

    /** The face a box of [boxKey] showed last, for its first frame. */
    internal fun last(boxKey: String): Ready? = shown.get(boxKey)

    /**
     * [views] as real views, made off the main thread. Views that need the main thread to
     * be made are made there.
     */
    internal suspend fun ready(context: Context, views: RemoteViews, look: Look, boxKey: String): Ready {
        val kept = applied.get(views)?.takeIf { it.parent == null }
        val view = kept ?: try {
            withContext(lanes) { apply(context, views, look) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            withContext(Dispatchers.Main) { apply(context, views, look) }
        }
        applied.put(views, view)
        return Ready(views, view, look).also { shown.put(boxKey, it) }
    }

    internal fun apply(context: Context, views: RemoteViews, look: Look): View {
        val themed = context.applicationContext.forLook(look)
        return views.apply(themed, FrameLayout(themed))
    }

    // A screen full of cards must not take every core.
    private val lanes = Dispatchers.Default.limitedParallelism(2)

    /** As [views], made new each time: a picture is kept by [FacePictures] itself. */
    internal suspend fun fresh(context: Context, type: String, size: DpSize, look: Look, key: WidgetKey?): RemoteViews? =
        views(context, type, size, look, key = key, keep = false)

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
        keep: Boolean = true,
    ): RemoteViews? = withContext(lanes) {
        val spec = WidgetRegistry.spec(type)?.takeIf { WidgetRegistry.isBuilt(context, type) } ?: return@withContext null
        val resolved = if (look.mode != "auto") look else {
            look.copy(mode = computeAutoMode(System.currentTimeMillis(), ZoneId.systemDefault()))
        }
        val drawn = context.forLook(resolved)
        // Real data changes, so only the made up faces are kept.
        val kept = if (key != null || !keep) null else drawn.resources.configuration.let {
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

/** The tag of a face that still waits for its face. */
const val PREVIEW_LOADING_TAG = LOADING

private sealed interface Face {
    data object Failed : Face
}

internal class Ready(val views: RemoteViews, val view: View, val look: Look) : Face

/**
 * The face as a picture, in the shape that is closest to the box [modifier] gives. The size
 * must be bounded. Until it is there and when it cannot be made, [icon] stands on a plain card.
 */
@Composable
fun WidgetPreviewBox(
    type: String,
    look: Look,
    modifier: Modifier = Modifier,
    key: WidgetKey? = null,
    @DrawableRes icon: Int = UmIcons.GridFill,
) {
    BoxWithConstraints(modifier) {
        WidgetPicture(type, look, FaceSize.nearest(maxWidth.value, maxHeight.value), Modifier.fillMaxSize(), key, icon)
    }
}

private class Picture(val image: ImageBitmap?)

/** The face of [type] at [face], scaled to fit the box. See [FacePictures]. */
@Composable
fun WidgetPicture(
    type: String,
    look: Look,
    face: FaceSize,
    modifier: Modifier = Modifier,
    key: WidgetKey? = null,
    @DrawableRes icon: Int = UmIcons.GridFill,
) {
    val context = LocalContext.current
    val configuration = LocalConfiguration.current
    val changes = changesOf(key)
    val slot = "$type|$face|${key?.profileId}|${key?.instanceId}"
    val first = remember(slot) {
        val now = if (key == null) FacePictures.now(context, type, face, look) else null
        (now ?: FacePictures.last(slot))?.let { Picture(it) }
    }
    // The old picture stays while the next one is made.
    val picture by produceState(first, type, look, face, key, changes, configuration) {
        // Not before the settings were read, or the face would be drawn twice.
        if (changes == null) return@produceState
        value = Picture(FacePictures.get(context, type, face, look, key, slot))
    }
    val image = picture?.image
    Box(modifier.clearAndSetSemantics { testTag = if (picture == null) LOADING else "um-preview-$type" }, Alignment.Center) {
        if (image != null) {
            Image(image, null, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
        } else {
            Box(Modifier.aspectRatio(face.ratio).background(UmTheme.colors.surface, RoundedCornerShape(16.dp)), Alignment.Center) {
                Image(painterResource(icon), null, Modifier.size(32.dp), colorFilter = ColorFilter.tint(UmTheme.colors.ink4))
            }
        }
    }
}

/**
 * [WidgetPreview.views] as live views at the size [modifier] gives, with touch turned off, for
 * the page of one widget. The size must be bounded. When the face cannot be made, [icon]
 * stands in its place.
 */
@Composable
fun WidgetLiveBox(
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
        val boxKey = "$type|$size|$look|$key|${configuration.fontScale}|${configuration.densityDpi}|${configuration.locales}"
        // The old face stays while the next one is made.
        val face by produceState<Face?>(WidgetPreview.last(boxKey), type, look, size, key, changes, configuration) {
            // Not before the settings were read, or the face would be built twice.
            if (changes == null) return@produceState
            value = try {
                val app = context.applicationContext
                WidgetPreview.views(app, type, size, look, key = key)?.let { WidgetPreview.ready(app, it, look, boxKey) }
                    ?: Face.Failed
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Um", "no preview of $type: ${e.javaClass.name}")
                Face.Failed
            }
        }
        var broken by remember(face) { mutableStateOf(false) }
        val ready = (face as? Ready)?.takeUnless { broken }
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
                    // The views are free for the next box that shows this face.
                    onRelease = { it.clear() },
                    update = { if (!it.show(ready)) broken = true },
                )
            }
        }
    }
}

/**
 * A number that grows when what a face of [key] reads from the settings has changed,
 * `null` until they were read once.
 */
@Composable
private fun changesOf(key: WidgetKey?): Int? {
    val context = LocalContext.current
    var changes by remember(key) { mutableStateOf(if (key == null) 0 else null) }
    LaunchedEffect(key) {
        if (key == null) return@LaunchedEffect
        val ws = withContext(Dispatchers.IO) { WidgetPusher.of(context)?.workspace(key.profileId) }
        if (ws == null) {
            changes = 0
            return@LaunchedEffect
        }
        combine(ws.regs.table(Paths.of("ws", key.instanceId) + "/"), ws.regs.table("s/")) { own, app -> own to app }
            .distinctUntilChanged()
            .collect { changes = (changes ?: -1) + 1 }
    }
    return changes
}

/** Holds the applied views of a face. It is a picture: no touch, no focus and nothing for TalkBack. */
private class Frozen(context: Context) : FrameLayout(context) {
    private var shown: View? = null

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
    fun show(face: Ready): Boolean {
        if (shown != null && shown?.parent === this && shown?.tag === face.views) return true
        clear()
        return try {
            // Another box may show the same face: a view has one parent only.
            val view = face.view.takeIf { it.parent == null } ?: WidgetPreview.apply(context, face.views, face.look)
            view.tag = face.views
            addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
            shown = view
            true
        } catch (e: Exception) {
            Log.w("Um", "preview not shown: ${e.javaClass.name}")
            false
        }
    }
}
