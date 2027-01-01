package me.undistracted.data.google

import java.security.MessageDigest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.net.ApiClient
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

/** Who signed in. */
data class UserInfo(val name: String, val email: String, val picture: String?) {
    override fun toString() = "UserInfo"
}

/**
 * The profile id of an account, as app/profiles/account.js makes it: the same on
 * every device and it does not give the address away.
 */
fun accountId(email: String): String {
    val text = "undistracted-me:${email.trim().lowercase()}"
    val hash = MessageDigest.getInstance("SHA-256").digest(text.toByteArray())
    return "g" + hash.take(8).joinToString("") { "%02x".format(it) }
}

suspend fun userInfo(
    client: ApiClient,
    token: String,
    base: HttpUrl = "https://www.googleapis.com/".toHttpUrl(),
): Loadable<UserInfo> {
    val url = base.newBuilder().addPathSegments("oauth2/v2/userinfo").build()
    val answer = client.send("GET", url, token = token)
    val body = answer.value ?: return Loadable(null, null, answer.problem)
    val json: JsonObject? = runCatching { Json.parseToJsonElement(body).jsonObject }.getOrNull()
    fun text(name: String) = (json?.get(name) as? JsonPrimitive)?.contentOrNull
    val email = text("email")?.takeIf { it.isNotBlank() }
        ?: return Loadable(null, null, Problem.Failed)
    return Loadable(UserInfo(text("name").orEmpty(), email, text("picture")), answer.at, null)
}
