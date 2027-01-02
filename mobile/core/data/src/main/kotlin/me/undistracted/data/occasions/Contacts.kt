package me.undistracted.data.occasions

import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.Refresher
import me.undistracted.data.google.GoogleFeature
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Cached
import me.undistracted.data.store.Workspace
import me.undistracted.model.occasions.Occasion
import me.undistracted.model.occasions.parseContacts
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

/** Where the days of Google Contacts are kept. They stay on this phone. */
const val CONTACT_DAYS = "contacts_birthdays_cache"

private const val PEOPLE_URL = "https://people.googleapis.com/v1/people/me/connections"
private const val MOST = 2000
private val FRESH = 24.hours

private fun contactDays(cached: Cached?): List<Occasion> {
    val list = cached?.let { runCatching { Json.parseToJsonElement(it.json) }.getOrNull() } as? JsonArray
    return list.orEmpty().filterIsInstance<JsonObject>().mapNotNull(Occasion::read)
}

/** The days from Google Contacts, empty without an account. */
fun Workspace.contactDays(): Flow<List<Occasion>> = cache.watch(CONTACT_DAYS).map(::contactDays).distinctUntilChanged()

/** The days added by hand and those of the contacts. */
fun Workspace.allDays(): Flow<List<Occasion>> =
    combine(occasions.all, contactDays()) { own, contacts -> contacts + own }

suspend fun Workspace.allDaysNow(): List<Occasion> = allDays().first()

/** The birthdays of the People API, as app/utilities/googleContacts.js. A failure keeps what was read. */
class ContactsRefresher(
    private val ws: Workspace,
    private val api: ApiClient,
    private val tokens: GoogleTokens,
    private val now: () -> Long,
    private val url: HttpUrl = PEOPLE_URL.toHttpUrl(),
) : Refresher {
    override val key = "contacts"

    override suspend fun isDue(now: Long): Boolean {
        val at = ws.cache.get(CONTACT_DAYS)?.at ?: return true
        // A time in the future means the clock was set back.
        return now - at !in 0 until FRESH.inWholeMilliseconds
    }

    override suspend fun refresh() {
        var token = token(renew = false) ?: return
        val people = mutableListOf<JsonObject>()
        var page: String? = null
        var renewed = false
        do {
            val address = url.newBuilder()
                .addQueryParameter("personFields", "names,birthdays,events,photos")
                .addQueryParameter("pageSize", "200")
                .addQueryParameter("sortOrder", "FIRST_NAME_ASCENDING")
            page?.let { address.addQueryParameter("pageToken", it) }
            var answer = api.get(address.build(), Duration.ZERO, token)
            if (answer.value == null && !renewed) {
                renewed = true
                token = token(renew = true) ?: return
                answer = api.get(address.build(), Duration.ZERO, token)
            }
            val json = answer.value?.let { runCatching { Json.parseToJsonElement(it) as JsonObject }.getOrNull() } ?: return
            people += (json["connections"] as? JsonArray).orEmpty().filterIsInstance<JsonObject>()
            page = (json["nextPageToken"] as? JsonPrimitive)?.content
        } while (page != null && people.size < MOST)
        ws.cache.put(CONTACT_DAYS, JsonArray(parseContacts(people)).toString(), now())
    }

    private suspend fun token(renew: Boolean): String? =
        (tokens.token(ws.profileId, renew) as? TokenState.Ok)?.takeIf { it.allows(GoogleFeature.Contacts) }?.token
}
