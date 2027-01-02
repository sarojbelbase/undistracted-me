package me.undistracted.data.bookmark

import java.util.Base64
import kotlin.time.Duration.Companion.seconds
import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace
import me.undistracted.model.bookmark.iconHost
import okhttp3.HttpUrl.Companion.toHttpUrl

private const val NONE = "none"
private const val FRESH = 7 * 86_400_000L

// A list of sites draws at once, so one that hangs does not hold it long.
private val WAIT = 5.seconds

/** The icons of sites, from our own API, kept for a week. */
object BookmarkData : FeatureData {
    private class Net(val api: () -> ApiClient, val now: () -> Long)

    @Volatile private var net: Net? = null

    /** The app says once at start how icons are fetched. */
    fun connect(api: () -> ApiClient, now: () -> Long) {
        net = Net(api, now)
    }

    /** The picture of the site of [url], `null` when a letter must stand for it. */
    suspend fun icon(ws: Workspace, url: String): ByteArray? {
        val host = iconHost(url) ?: return null
        val key = "favicon/$host"
        val kept = ws.cache.get(key)
        fun bytes(text: String) = if (text == NONE) null else runCatching { Base64.getDecoder().decode(text) }.getOrNull()
        val net = net ?: return kept?.let { bytes(it.json) }
        if (kept != null && net.now() - kept.at in 0..FRESH) return bytes(kept.json)
        val address = "${ApiClient.API}/favicon".toHttpUrl().newBuilder()
            .addQueryParameter("domain", host)
            .addQueryParameter("sz", "64")
            .build()
        // Without an answer the old one stays and is asked for again.
        val fresh = net.api().picture(address, WAIT).value ?: return kept?.let { bytes(it.json) }
        ws.cache.put(key, if (fresh.isEmpty()) NONE else Base64.getEncoder().encodeToString(fresh), net.now())
        return fresh.takeIf { it.isNotEmpty() }
    }

    override fun refreshers(ws: Workspace): List<Refresher> = emptyList()
    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
