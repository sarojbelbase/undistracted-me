package me.undistracted.data.google

import java.time.Instant
import java.util.UUID
import kotlin.time.Duration.Companion.seconds
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import me.undistracted.data.net.Answer
import me.undistracted.data.net.ApiClient
import me.undistracted.data.net.NoAnswer
import me.undistracted.data.net.refusal
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveFile
import me.undistracted.sync.DriveSaved
import me.undistracted.sync.SyncError
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

private const val JSON_TYPE = "application/json"
private const val FIELDS = "id,md5Checksum"
private val TIMEOUT = 30.seconds

/**
 * The token for a Drive call, asked again with [renew] after a 401. `null` means
 * signed out. Any other reason is thrown as a [SyncError].
 */
fun interface DriveToken {
    suspend fun token(renew: Boolean): String?
}

/** The app data folder of Google Drive, the `createDrive` of app/sync/drive.js. */
class GoogleDrive(
    private val client: ApiClient,
    private val token: DriveToken,
    private val base: HttpUrl = "https://www.googleapis.com/".toHttpUrl(),
) : Drive {

    private fun files(id: String? = null) = url("drive/v3/files", id)

    private fun upload(id: String? = null) = url("upload/drive/v3/files", id)

    private fun url(path: String, id: String?): HttpUrl.Builder {
        val builder = base.newBuilder().addPathSegments(path)
        if (id != null) builder.addPathSegment(id)
        return builder
    }

    /** `null` for a 404. */
    private suspend fun call(
        url: HttpUrl.Builder,
        method: String = "GET",
        body: RequestBody? = null,
        renewed: Boolean = false,
    ): Answer? {
        val key = token.token(renewed) ?: throw SyncError("signed_out")
        val request = Request.Builder()
            .url(url.build())
            .method(method, body)
            .header("Authorization", "Bearer $key")
            .header("Cache-Control", "no-store")
            .build()
        val answer = try {
            client.call(request, TIMEOUT)
        } catch (_: NoAnswer) {
            throw SyncError("offline")
        }
        return when {
            answer.ok -> answer
            answer.status == 404 -> null
            answer.status == 401 ->
                if (renewed) throw SyncError("signed_out") else call(url, method, body, renewed = true)
            // Busy, limits and server trouble fix themselves.
            else -> throw SyncError(refusal(answer.status, answer.body) ?: "offline")
        }
    }

    /** A body that is not what Drive sends, as from a Wi-Fi sign-in page. */
    private fun read(answer: Answer): JsonObject = try {
        Json.parseToJsonElement(answer.body).jsonObject
    } catch (_: IllegalArgumentException) {
        throw SyncError("offline")
    }

    private fun JsonObject.text(name: String) = (this[name] as? JsonPrimitive)?.contentOrNull

    private fun saved(answer: Answer): DriveSaved {
        val file = read(answer)
        return DriveSaved(file.text("id") ?: throw SyncError("offline"), file.text("md5Checksum").orEmpty())
    }

    override suspend fun list(): List<DriveFile> {
        val all = mutableListOf<DriveFile>()
        var page: String? = null
        do {
            val url = files()
                .addQueryParameter("spaces", "appDataFolder")
                .addQueryParameter("pageSize", "1000")
                .addQueryParameter("fields", "nextPageToken,files(id,name,md5Checksum,modifiedTime,size)")
            page?.let { url.addQueryParameter("pageToken", it) }
            val data = read(call(url) ?: throw SyncError("offline"))
            for (file in data["files"] as? JsonArray ?: JsonArray(emptyList())) {
                val json = file as? JsonObject ?: continue
                all += DriveFile(
                    id = json.text("id") ?: continue,
                    name = json.text("name").orEmpty(),
                    md5 = json.text("md5Checksum").orEmpty(),
                    at = runCatching { Instant.parse(json.text("modifiedTime")).toEpochMilli() }.getOrDefault(0),
                    size = json.text("size")?.toLongOrNull() ?: 0,
                )
            }
            page = data.text("nextPageToken")?.ifEmpty { null }
        } while (page != null)
        return all
    }

    override suspend fun read(id: String): String? = call(files(id).addQueryParameter("alt", "media"))?.body

    override suspend fun create(name: String, text: String): DriveSaved {
        val edge = "um${UUID.randomUUID()}"
        val about = buildJsonObject {
            put("name", name)
            put("parents", buildJsonArray { add(JsonPrimitive("appDataFolder")) })
            put("mimeType", JSON_TYPE)
        }.toString()
        val part = { content: String -> "--$edge\r\nContent-Type: $JSON_TYPE; charset=UTF-8\r\n\r\n$content\r\n" }
        val body = "${part(about)}${part(text)}--$edge--".toByteArray()
            .toRequestBody("multipart/related; boundary=$edge".toMediaType())
        val url = upload().addQueryParameter("uploadType", "multipart").addQueryParameter("fields", FIELDS)
        return saved(call(url, "POST", body) ?: throw SyncError("offline"))
    }

    override suspend fun update(id: String, text: String): DriveSaved? {
        val url = upload(id).addQueryParameter("uploadType", "media").addQueryParameter("fields", FIELDS)
        return call(url, "PATCH", text.toByteArray().toRequestBody(JSON_TYPE.toMediaType()))?.let(::saved)
    }

    override suspend fun remove(id: String) {
        call(files(id), "DELETE")
    }
}
