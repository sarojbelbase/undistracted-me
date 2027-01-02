package me.undistracted.widgets.bookmark

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.Action
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.color.ColorProvider as DayNight
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.size
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import kotlinx.serialization.Serializable
import me.undistracted.data.bookmark.BookmarkData
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmColors
import me.undistracted.design.WidgetTheme
import me.undistracted.model.bookmark.getHostname
import me.undistracted.model.bookmark.nameHue
import me.undistracted.model.pocket.isSingleHttpUrl
import me.undistracted.widgets.R
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.WIDGET_TEXT

// What the two bookmark widgets share: one site, its icon and the way to it.

private const val LINK_PARTS = 8

/**
 * One site as a face takes it. [link] is the address in pieces, as a widget cuts a long
 * text, and empty when it is no web address. [icon] names a picture in [SiteIcons].
 */
@Serializable
data class Site(
    val link: List<String>,
    val name: String,
    val letter: String,
    val hue: Int,
    val icon: String = "",
) {
    val url: String get() = link.joinToString("")
}

internal fun siteOf(url: String, name: String, icon: String = ""): Site {
    val parts = url.takeIf(::isSingleHttpUrl)?.chunked(WIDGET_TEXT).orEmpty()
    return Site(
        link = if (parts.size > LINK_PARTS) emptyList() else parts,
        name = name,
        letter = name.trim().let { if (it.isEmpty()) "" else String(Character.toChars(it.codePointAt(0))).uppercase() },
        hue = nameHue(getHostname(url)),
        icon = icon,
    )
}

/** The decoded icons of the sites on the widgets, so that a face reads nothing. */
internal object SiteIcons {
    private val made = LruCache<String, Bitmap>(48)

    /** The name of the picture of [url] for [get], empty for a letter. */
    suspend fun load(ws: Workspace, url: String): String {
        val bytes = BookmarkData.icon(ws, url) ?: return ""
        val key = "${getHostname(url)}@${bytes.contentHashCode()}"
        if (made.get(key) == null) {
            val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return ""
            val small = if (bitmap.width <= 64 && bitmap.height <= 64) bitmap else Bitmap.createScaledBitmap(bitmap, 64, 64, true)
            made.put(key, small)
        }
        return key
    }

    fun get(key: String): Bitmap? = made.get(key)
}

/** Opens [url] in the browser. Only an http or https address leaves the app. */
internal fun browse(url: String): Action? = url.takeIf(::isSingleHttpUrl)?.let {
    actionStartActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(it))
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
}

/** [text] whole, or its start with "…". */
internal fun FaceBox.shortened(text: String, width: Dp, size: TextUnit, weight: Int): String? {
    val one = text.replace('\n', ' ')
    fun fits(it: String) = TextFit.width(it, size, weight, fontScale) <= width
    if (fits(one)) return one
    var max = one.length - 1
    while (max > 0) {
        val cut = TextFit.cut(one, max)
        if (cut.isEmpty()) break
        if (fits("$cut…")) return "$cut…"
        max = cut.length - 1
    }
    return null
}

@Composable
internal fun Label(text: String, size: TextUnit, color: ColorProvider, weight: FontWeight, lines: Int = 1) = Text(
    text,
    style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = TextAlign.Center),
    maxLines = lines,
)

/** The icon of the site, else its first letter on the color of its name. */
@Composable
internal fun SiteMark(site: Site, size: Dp, box: FaceBox, theme: WidgetTheme) {
    val bitmap = site.icon.takeIf { it.isNotEmpty() }?.let { SiteIcons.get(it) }
    if (bitmap != null) {
        Image(ImageProvider(bitmap), contentDescription = null, modifier = GlanceModifier.size(size))
        return
    }
    val brand = Color.hsl(site.hue.toFloat(), 0.62f, 0.48f)
    fun letterOn(colors: UmColors) = if (colors.mono(brand) == brand) colors.onSolid else colors.cardBg
    Box(
        GlanceModifier.size(size)
            .background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.mono(brand)))
            .cornerRadius(8.dp),
        contentAlignment = Alignment.Center,
    ) {
        // The letter does not grow past its tile.
        // Some scripts stand taller than Latin letters.
        val tall = if (site.letter.any { it.code in 0x0590..0x1FFF }) 1.3f else 1f
        listOf(22, 18, 15, 13, 11, 9, 7).map { it.sp }
            .firstOrNull { box.line(it) * tall <= size && TextFit.width(site.letter, it, 700, box.fontScale) <= size }
            ?.let { Label(site.letter, it, DayNight(day = letterOn(theme.day), night = letterOn(theme.night)), FontWeight.Bold) }
    }
}
