package me.undistracted.data.calendar

import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import me.undistracted.data.Problem
import me.undistracted.data.Refresher
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Cached
import me.undistracted.data.store.Workspace
import me.undistracted.model.calendar.HolidayLookup
import me.undistracted.model.calendar.holidayLookup
import me.undistracted.model.shared.Holiday
import me.undistracted.model.shared.Holidays
import me.undistracted.model.shared.Shared
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

private const val KEY = "holidays"
private const val HOLIDAYS_URL = "https://app.undistracted.me/holidays.json"
private val FRESH = 24.hours
private val JSON = Json { ignoreUnknownKeys = true }

private fun read(text: String): List<Holiday>? = runCatching { JSON.decodeFromString<Holidays>(text).holidays }.getOrNull()

private fun lookup(cached: Cached?): HolidayLookup = holidayLookup(cached?.let { read(it.json) } ?: Shared.holidays.holidays)

/** The holidays: the fetched ones, and until then the copy that came with the app. */
class CalendarRepo(private val ws: Workspace) {
    val holidays: Flow<HolidayLookup> = ws.cache.watch(KEY).map(::lookup)

    suspend fun holidaysNow(): HolidayLookup = lookup(ws.cache.get(KEY))

    companion object {
        fun of(ws: Workspace): CalendarRepo = ws.repo(CalendarRepo::class, ::CalendarRepo)
    }
}

/** Fetches the holidays once a day. */
class HolidaysRefresher(
    private val ws: Workspace,
    private val api: ApiClient,
    private val now: () -> Long,
    private val url: HttpUrl = HOLIDAYS_URL.toHttpUrl(),
) : Refresher {
    override val key = KEY

    override suspend fun isDue(now: Long): Boolean {
        val at = ws.cache.get(KEY)?.at ?: return true
        return now - at !in 0 until FRESH.inWholeMilliseconds
    }

    override suspend fun refresh() {
        fetch()
    }

    /** What went wrong, `null` when the holidays are new. What was kept stays when it fails. */
    suspend fun fetch(): Problem? {
        val answer = api.get(url, Duration.ZERO)
        val body = answer.value?.takeIf { answer.problem == null } ?: return answer.problem ?: Problem.Failed
        if (read(body) == null) return Problem.Failed
        ws.cache.put(KEY, body, now())
        return null
    }
}
