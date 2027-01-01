package me.undistracted.data.events

import java.time.Instant
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.Refresher
import me.undistracted.data.google.GoogleFeature
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace
import me.undistracted.model.events.fromGoogle
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

private const val EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
private const val WANTED = 32
private const val PAGES = 5
private val FRESH = 15.minutes

/** The coming events of the main Google calendar, as app/utilities/googleCalendar.js. */
class GoogleCalendarRefresher(
    private val ws: Workspace,
    private val api: ApiClient,
    private val tokens: GoogleTokens,
    private val now: () -> Long,
    private val url: HttpUrl = EVENTS_URL.toHttpUrl(),
) : Refresher {
    override val key = "calendar"

    override suspend fun isDue(now: Long): Boolean {
        val at = ws.cache.get(GOOGLE_EVENTS)?.at ?: return true
        // A time in the future means the clock was set back.
        return now - at !in 0 until FRESH.inWholeMilliseconds
    }

    override suspend fun refresh() {
        fetch()
    }

    /** What went wrong, `null` when the events are new. What was kept stays when it fails. */
    suspend fun fetch(): Problem? {
        var token = token(renew = false) ?: return Problem.SignedOut
        val events = mutableListOf<JsonObject>()
        val from = Instant.ofEpochMilli(now()).toString()
        var page: String? = null
        var pages = 0
        var renewed = false
        do {
            var answer = page(from, page, token)
            if (answer.problem == Problem.SignedOut && !renewed) {
                renewed = true
                token = token(renew = true) ?: return Problem.SignedOut
                answer = page(from, page, token)
            }
            val body = answer.value ?: return answer.problem ?: Problem.Failed
            val json = runCatching { Json.parseToJsonElement(body) as JsonObject }.getOrNull() ?: return Problem.Failed
            (json["items"] as? JsonArray).orEmpty().filterIsInstance<JsonObject>()
                .filter { (it["eventType"] as? JsonPrimitive)?.content == "default" }
                .mapTo(events, ::fromGoogle)
            page = (json["nextPageToken"] as? JsonPrimitive)?.content
        } while (page != null && events.size < WANTED && ++pages < PAGES)
        ws.cache.put(GOOGLE_EVENTS, JsonArray(events.take(WANTED)).toString(), now())
        return null
    }

    private suspend fun token(renew: Boolean): String? =
        (tokens.token(ws.profileId, renew) as? TokenState.Ok)?.takeIf { it.allows(GoogleFeature.Calendar) }?.token

    private suspend fun page(from: String, page: String?, token: String): Loadable<String> {
        val address = url.newBuilder()
            .addQueryParameter("maxResults", "$WANTED")
            .addQueryParameter("orderBy", "startTime")
            .addQueryParameter("singleEvents", "true")
            .addQueryParameter("timeMin", from)
        if (page != null) address.addQueryParameter("pageToken", page)
        return api.get(address.build(), Duration.ZERO, token)
    }
}
