package me.undistracted.data.net

import java.io.File
import java.io.IOException
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import okhttp3.Cache
import okhttp3.CacheControl
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody

private const val CACHE_BYTES = 10L * 1024 * 1024
private const val SAVED_AT = "Um-At"
private val NEEDS_BODY = setOf("POST", "PUT", "PATCH")
private val COORDINATES = listOf("latitude", "longitude", "lat", "lon")

/** What a server said. */
internal class Answer(val status: Int, val body: String) {
    val ok get() = status in 200..299
}

/** No answer to give: nothing went out or nothing came back. */
internal class NoAnswer(val problem: Problem) : IOException("No answer")

/** `full` or `no_access` when a Google style error body says so. */
internal fun refusal(status: Int, body: String): String? {
    val why = runCatching {
        Json.parseToJsonElement(body).jsonObject.getValue("error").jsonObject.getValue("errors")
            .jsonArray.first().jsonObject.getValue("reason").jsonPrimitive.content
    }.getOrDefault("")
    return when {
        why.contains("storageQuota", true) -> "full"
        status == 403 && Regex("insufficient|permission|accessNotConfigured", RegexOption.IGNORE_CASE)
            .containsMatchIn(why) -> "no_access"
        else -> null
    }
}

/**
 * The one way out to the internet. Nothing goes out while offline or while the
 * [Breaker] holds the host. Nothing is logged.
 *
 * Answers to requests without a token are kept in [cacheDir]. Answers for a token
 * are somebody's own records and are never written there.
 */
class ApiClient(
    private val online: Online,
    version: String,
    cacheDir: File? = null,
    private val clock: Clock = DeviceClock,
    private val breaker: Breaker = Breaker(clock),
) {
    private val agent = "UndistractedMe-Android/$version"

    private val http = OkHttpClient.Builder()
        .cache(cacheDir?.let { Cache(File(it, "http"), CACHE_BYTES) })
        .addNetworkInterceptor(::keep)
        .build()

    /** How long an answer is fresh is for the caller to say, not for the server. */
    private fun keep(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (!response.isSuccessful || chain.request().cacheControl.noStore) return response
        return response.newBuilder()
            .removeHeader("Pragma")
            .removeHeader("Expires")
            .removeHeader("Vary")
            .header("Cache-Control", "private, max-age=31536000")
            .header(SAVED_AT, clock.now().toString())
            .build()
    }

    /** A saved answer younger than [maxAge] is given without asking. */
    suspend fun get(
        url: HttpUrl,
        maxAge: Duration,
        token: String? = null,
        timeout: Duration = TIMEOUT,
    ): Loadable<String> {
        val request = request(url, token).apply {
            cacheControl(if (token == null) CacheControl.FORCE_NETWORK else CacheControl.Builder().noStore().build())
        }.build()
        val saved = if (token == null) saved(request) else null
        // Saved "in the future" means the clock was set back: how old it is, nobody knows.
        if (saved != null && clock.now() - saved.at!! in 0..maxAge.inWholeMilliseconds) {
            return saved.copy(problem = if (online.isOnline()) null else Problem.Offline)
        }
        val fresh = load(request, timeout)
        return if (fresh.problem == null || saved == null) fresh else saved.copy(problem = fresh.problem)
    }

    /** A small picture, as the icon of a site. Never kept here: the caller keeps it. Empty when there is none. */
    suspend fun picture(url: HttpUrl, timeout: Duration = TIMEOUT): Loadable<ByteArray> {
        val request = request(url, null).cacheControl(CacheControl.Builder().noStore().build()).build()
        val answer = try {
            // This charset keeps every byte as it is.
            call(request, timeout) { it.bytes().toString(Charsets.ISO_8859_1) }
        } catch (e: NoAnswer) {
            return Loadable(null, null, e.problem)
        }
        if (!answer.ok) return Loadable(null, null, Problem.Failed)
        return Loadable(answer.body.toByteArray(Charsets.ISO_8859_1), clock.now(), null)
    }

    /** A change on a server. It is sent once and never saved. */
    suspend fun send(
        method: String,
        url: HttpUrl,
        body: String? = null,
        token: String? = null,
        contentType: String = "application/json",
        timeout: Duration = TIMEOUT,
    ): Loadable<String> {
        val bytes = body?.toByteArray() ?: ByteArray(0).takeIf { method in NEEDS_BODY }
        val request = request(url, token)
            .cacheControl(CacheControl.Builder().noStore().build())
            .method(method, bytes?.toRequestBody(contentType.toMediaType()))
            .build()
        return load(request, timeout)
    }

    private fun request(url: HttpUrl, token: String?): Request.Builder {
        val builder = Request.Builder().url(coarse(url))
        if (token != null) builder.header("Authorization", "Bearer $token")
        return builder
    }

    /** Coordinates leave with 2 decimals, about a kilometer. */
    private fun coarse(url: HttpUrl): HttpUrl {
        val builder = url.newBuilder()
        for (name in COORDINATES) {
            val value = url.queryParameter(name)?.toDoubleOrNull() ?: continue
            builder.setQueryParameter(name, String.format(Locale.ROOT, "%.2f", value))
        }
        return builder.build()
    }

    private suspend fun saved(request: Request): Loadable<String>? = withContext(Dispatchers.IO) {
        try {
            http.newCall(request.newBuilder().cacheControl(CacheControl.FORCE_CACHE).build()).execute().use {
                val at = it.header(SAVED_AT)?.toLongOrNull()
                if (it.isSuccessful && at != null) Loadable(it.body.string(), at, null) else null
            }
        } catch (_: IOException) {
            null
        }
    }

    private suspend fun load(request: Request, timeout: Duration): Loadable<String> {
        val answer = try {
            call(request, timeout)
        } catch (e: NoAnswer) {
            return Loadable(null, null, e.problem)
        }
        if (answer.ok) return Loadable(answer.body, clock.now(), null)
        val problem = when {
            answer.status == 401 -> Problem.SignedOut
            else -> when (refusal(answer.status, answer.body)) {
                "full" -> Problem.Full
                "no_access" -> Problem.NoScope
                else -> Problem.Failed
            }
        }
        return Loadable(null, null, problem)
    }

    /** One request through the breaker. Throws [NoAnswer]. */
    internal suspend fun call(request: Request, timeout: Duration, read: (ResponseBody) -> String = ResponseBody::string): Answer {
        if (!online.isOnline()) {
            // What failed before says nothing about the next connection.
            breaker.reset()
            throw NoAnswer(Problem.Offline)
        }
        val host = "${request.url.host}:${request.url.port}"
        when (breaker.pass(host)) {
            null -> Unit
            Breaker.Hold.NoAnswer -> throw NoAnswer(Problem.Offline)
            else -> throw NoAnswer(Problem.Failed)
        }
        val call = http.newCall(request.newBuilder().header("User-Agent", agent).build())
        call.timeout().timeout(timeout.inWholeMilliseconds, TimeUnit.MILLISECONDS)
        val (answer, retryAfter) = try {
            call.await(read)
        } catch (e: CancellationException) {
            breaker.canceled(host)
            throw e
        } catch (_: IOException) {
            if (online.isOnline()) breaker.failed(host, Breaker.Hold.NoAnswer) else breaker.canceled(host)
            throw NoAnswer(Problem.Offline)
        }
        when {
            retryAfter != null && (answer.status == 429 || answer.status == 503) -> breaker.limited(host, retryAfter)
            answer.status == 429 -> breaker.failed(host, Breaker.Hold.Limited)
            answer.status >= 500 -> breaker.failed(host, Breaker.Hold.Trouble)
            else -> breaker.answered(host)
        }
        return answer
    }

    /** The answer and how long the server asks to wait, in ms. */
    private suspend fun Call.await(read: (ResponseBody) -> String): Pair<Answer, Long?> = suspendCancellableCoroutine { waiting ->
        waiting.invokeOnCancellation { cancel() }
        enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) = waiting.resumeWithException(e)

            override fun onResponse(call: Call, response: Response) {
                try {
                    response.use { waiting.resume(Answer(it.code, read(it.body)) to retryAfter(it)) }
                } catch (e: IOException) {
                    waiting.resumeWithException(e)
                }
            }
        })
    }

    private fun retryAfter(response: Response): Long? {
        val value = response.header("Retry-After") ?: return null
        value.trim().toLongOrNull()?.let { return it * 1000 }
        return response.headers.getDate("Retry-After")?.let { maxOf(0, it.time - clock.now()) }
    }

    companion object {
        const val API = "https://api.undistracted.me"
        private val TIMEOUT = 15.seconds
    }
}
