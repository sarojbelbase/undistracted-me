package me.undistracted.data.dailys

import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import me.undistracted.data.FeatureData
import me.undistracted.data.Refresher
import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

private const val KEY = "joke"
private val WAIT = 6.seconds

/** The joke of the day. Quotes and facts are built in. */
object DailysData : FeatureData {
    private class Net(val api: () -> ApiClient, val url: HttpUrl)

    @Volatile private var net: Net? = null

    /** The app says once at start how jokes are fetched. */
    fun connect(api: () -> ApiClient, url: HttpUrl = "${ApiClient.API}/joke".toHttpUrl()) {
        net = Net(api, url)
    }

    /**
     * The joke of [day] at the place [step], asked for once. `null` without internet or when
     * the answer is no joke: a quote stands in then.
     */
    suspend fun joke(ws: Workspace, day: Long, step: Long, now: Long): String? {
        val kept = ws.cache.get(KEY)?.let { runCatching { Json.parseToJsonElement(it.json).jsonObject }.getOrNull() }
        fun number(field: String) = (kept?.get(field) as? JsonPrimitive)?.longOrNull
        if (number("day") == day && number("step") == step) return (kept?.get(KEY) as? JsonPrimitive)?.content
        val net = net ?: return null
        val answer = net.api().get(net.url, Duration.ZERO, timeout = WAIT)
        if (answer.problem != null) return null
        val joke = runCatching { (Json.parseToJsonElement(answer.value!!).jsonObject[KEY] as? JsonPrimitive)?.content }
            .getOrNull()?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val stored = mapOf("day" to JsonPrimitive(day), "step" to JsonPrimitive(step), KEY to JsonPrimitive(joke))
        ws.cache.put(KEY, JsonObject(stored).toString(), now)
        return joke
    }

    override fun refreshers(ws: Workspace): List<Refresher> = emptyList()
    override fun notices(ws: Workspace): List<NoticeSource> = emptyList()
}
