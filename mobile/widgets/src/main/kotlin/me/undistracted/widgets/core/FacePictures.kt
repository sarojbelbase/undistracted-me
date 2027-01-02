package me.undistracted.widgets.core

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Log
import android.util.LruCache
import android.view.View
import android.widget.RemoteViews
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.resume
import kotlin.math.abs
import kotlin.math.ln
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import me.undistracted.design.Look
import me.undistracted.design.R as DesignR
import me.undistracted.design.WidgetTheme

/** The sizes a face is drawn at as a picture, in dp. */
enum class FaceSize(val width: Int, val height: Int) {
    Small(150, 150),
    Medium(320, 150),
    Large(320, 300);

    val size: DpSize get() = DpSize(width.dp, height.dp)
    val ratio: Float get() = width.toFloat() / height

    companion object {
        /** The one whose shape is closest to a box of [width] by [height] dp. A narrow box never takes [Large]. */
        fun nearest(width: Float, height: Float): FaceSize = entries.filter { it != Large || width >= NARROW }
            .minBy { abs(ln(width / height) - ln(it.ratio)) }

        private const val NARROW = 240f
    }
}

/**
 * Faces as pictures, drawn off the main thread, so that a list of them scrolls smoothly. Made
 * up faces are kept in memory and on disk. Faces with real data are kept in memory only.
 */
object FacePictures {
    private const val BYTES = 16 * 1024 * 1024
    private const val FOLDER = "faces"
    private const val OLD_MS = 3 * 24 * 60 * 60 * 1000L

    private val memory = object : LruCache<String, ImageBitmap>(BYTES) {
        override fun sizeOf(key: String, value: ImageBitmap) = value.width * value.height * 4
    }
    private val lastKeys = ConcurrentHashMap<String, String>()
    private val one = Mutex()
    private var cleaned = false

    /** How many pictures were drawn, for tests. */
    @Volatile
    internal var made = 0
        private set

    /** As after a fresh start, for tests. */
    fun forget() {
        memory.evictAll()
        lastKeys.clear()
        cleaned = false
    }

    /** What [slot] showed last, for the first frame and while a new one is made. */
    internal fun last(slot: String): ImageBitmap? = lastKeys[slot]?.let { memory.get(it) }

    /** The made up face when it is in memory, without waiting. */
    internal fun now(context: Context, type: String, face: FaceSize, look: Look): ImageBitmap? =
        memory.get(keyOf(context, type, face, resolved(look)))

    /**
     * The face of [type], or null when it cannot be made. With a [widget] it shows the real data
     * of that one and is drawn again each time.
     */
    internal suspend fun get(
        context: Context,
        type: String,
        face: FaceSize,
        look: Look,
        widget: WidgetKey?,
        slot: String,
    ): ImageBitmap? {
        val app = context.applicationContext
        val shown = resolved(look)
        val key = if (widget == null) keyOf(context, type, face, shown) else "real|$slot"
        if (widget != null) {
            val drawn = one.withLock { draw(context, type, face, shown, widget) } ?: return null
            return drawn.asImageBitmap().also { keep(key, slot, it) }
        }
        memory.get(key)?.let { return it.also { lastKeys[slot] = key } }
        // A clock picture is old within a minute, so the disk would only fill up with them.
        val file = if (type == "clock" || type == "progress") null else withContext(Dispatchers.IO) { file(app, key) }
        file?.let { read(it) }?.let { return it.also { image -> keep(key, slot, image) } }
        return one.withLock {
            memory.get(key) ?: draw(context, type, face, shown, null)?.let { bitmap ->
                file?.let { write(bitmap, it) }
                bitmap.asImageBitmap().also { keep(key, slot, it) }
            }
        }?.also { lastKeys[slot] = key }
    }

    private fun keep(key: String, slot: String, image: ImageBitmap) {
        memory.put(key, image)
        lastKeys[slot] = key
    }

    private fun resolved(look: Look): Look = if (look.mode != "auto") look else {
        look.copy(mode = me.undistracted.model.look.computeAutoMode(System.currentTimeMillis(), java.time.ZoneId.systemDefault()))
    }

    private fun keyOf(context: Context, type: String, face: FaceSize, look: Look): String {
        val c = context.resources.configuration
        // The time and date faces show the moment they were made.
        val stamp = System.currentTimeMillis() / when (type) {
            "clock" -> 60_000L
            "progress" -> 3_600_000L
            else -> 86_400_000L
        }
        return "$type|$face|$look|${c.fontScale}|${c.densityDpi}|${c.locales}|${java.util.TimeZone.getDefault().id}|$stamp"
    }

    private fun version(context: Context): String = context.packageManager.getPackageInfo(context.packageName, 0)
        .let { "${if (Build.VERSION.SDK_INT >= 28) it.longVersionCode else 0}-${it.lastUpdateTime}" }

    private fun file(context: Context, key: String): File? = try {
        val version = version(context)
        val folder = File(context.cacheDir, FOLDER).apply { mkdirs() }
        if (!cleaned) {
            cleaned = true
            val old = System.currentTimeMillis() - OLD_MS
            folder.listFiles()?.filter { !it.name.startsWith("$version-") || it.lastModified() < old }?.forEach { it.delete() }
        }
        val hash = MessageDigest.getInstance("SHA-1").digest(key.toByteArray()).joinToString("") { "%02x".format(it) }
        File(folder, "$version-$hash.webp")
    } catch (e: Exception) {
        Log.w("Um", "no place for faces: ${e.javaClass.name}")
        null
    }

    /** A damaged file is thrown away and the face is drawn again. */
    private suspend fun read(file: File): ImageBitmap? = withContext(Dispatchers.IO) {
        if (!file.exists()) return@withContext null
        val bitmap = runCatching { BitmapFactory.decodeFile(file.path) }.getOrNull()
        if (bitmap == null) file.delete()
        bitmap?.also { it.prepareToDraw() }?.asImageBitmap()
    }

    private suspend fun write(bitmap: Bitmap, file: File) = withContext(Dispatchers.IO) {
        try {
            val part = File(file.path + ".part")
            @Suppress("DEPRECATION")
            val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSLESS else Bitmap.CompressFormat.WEBP
            part.outputStream().use { bitmap.compress(format, 100, it) }
            if (!part.renameTo(file)) part.delete()
        } catch (e: Exception) {
            Log.w("Um", "face not kept: ${e.javaClass.name}")
        }
    }

    private suspend fun draw(context: Context, type: String, face: FaceSize, look: Look, widget: WidgetKey?): Bitmap? = try {
        WidgetPreview.fresh(context.applicationContext, type, face.size, look, widget)?.let { views ->
            picture(context.applicationContext, type, views, face, look)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Um", "no picture of $type: ${e.javaClass.name}")
        null
    }

    /** [views] drawn on the own thread. Views that need the main thread are drawn there when it is idle. */
    internal suspend fun picture(context: Context, type: String, views: RemoteViews, face: FaceSize, look: Look): Bitmap? = try {
        try {
            withContext(Painter) { paint(context, type, views, face, look) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            withContext(Dispatchers.Main) {
                withTimeoutOrNull(500) { idle() }
                paint(context, type, views, face, look)
            }
        }.also { made++ }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Um", "face not drawn: ${e.javaClass.name}")
        null
    }

    private suspend fun idle() = suspendCancellableCoroutine { done ->
        Looper.myQueue().addIdleHandler {
            if (done.isActive) done.resume(Unit)
            false
        }
    }

    private fun paint(context: Context, type: String, views: RemoteViews, face: FaceSize, look: Look): Bitmap {
        val view = WidgetPreview.apply(context, views, look)
        val density = view.resources.displayMetrics.density
        val w = (face.width * density).toInt()
        val h = (face.height * density).toInt()
        view.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
        view.layout(0, 0, w, h)
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        view.draw(canvas)
        // A launcher rounds the corners itself, a canvas does not.
        val radius = WidgetTheme(look, type, null, null).radius?.let { it.value * density }
            ?: view.resources.getDimension(DesignR.dimen.um_card_radius)
        val corners = Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addRect(0f, 0f, w.toFloat(), h.toFloat(), Path.Direction.CW)
            addRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), radius, radius, Path.Direction.CW)
        }
        canvas.drawPath(corners, Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT) })
        bitmap.prepareToDraw()
        return bitmap
    }

    /** One thread of its own with a looper, which views ask for. */
    private object Painter : CoroutineDispatcher() {
        private var handler: Handler? = null

        override fun dispatch(context: CoroutineContext, block: Runnable) {
            synchronized(this) {
                if (handler?.post(block) == true) return
                val thread = HandlerThread("um-faces", android.os.Process.THREAD_PRIORITY_BACKGROUND).apply { start() }
                handler = Handler(thread.looper).also { it.post(block) }
            }
        }
    }
}
