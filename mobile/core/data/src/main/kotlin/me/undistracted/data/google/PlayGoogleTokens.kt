package me.undistracted.data.google

import android.accounts.Account
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.annotation.StringRes
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import com.google.android.gms.tasks.Task
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import me.undistracted.data.R
import me.undistracted.data.net.Clock
import me.undistracted.data.net.DeviceClock

/** A null [account] is "whoever is picked". */
data class AuthRequest(val account: String?, val scopes: List<String>, val chooseAccount: Boolean = false) {
    override fun toString() = "AuthRequest(scopes=$scopes, chooseAccount=$chooseAccount)"
}

sealed interface AuthResult {
    data class Token(val token: String, val scopes: Set<String>, val end: Long) : AuthResult {
        override fun toString() = "Token"
    }

    data class Screen(val intent: PendingIntent) : AuthResult

    data class Unavailable(@StringRes val words: Int) : AuthResult

    data object Offline : AuthResult

    /** Closed by the user or turned down by Google. */
    data object Refused : AuthResult
}

/** The `AuthorizationClient` of Play services, behind a door tests can stand in. */
interface PlayAuth {
    suspend fun authorize(request: AuthRequest): AuthResult
    fun fromScreen(data: Intent?): AuthResult
    suspend fun clearToken(token: String)
}

private val EARLY = 2.minutes.inWholeMilliseconds

private class Kept(val account: String, val token: AuthResult.Token)

/**
 * Plan A of the spec. [accountOf] gives the address a profile signed in with, or
 * null: without one nothing is asked, so no other account is ever picked.
 */
class PlayGoogleTokens(
    private val play: PlayAuth,
    private val accountOf: suspend (profileId: String) -> String?,
    private val clock: Clock = DeviceClock,
) : GoogleTokens {
    private val kept = ConcurrentHashMap<String, Kept>()
    private val lock = Mutex()

    override suspend fun token(profileId: String, renew: Boolean): TokenState {
        // Read before waiting: if it changes meanwhile, somebody else renewed it.
        val seen = kept[profileId]
        return lock.withLock {
            val account = accountOf(profileId)
            val old = kept[profileId]?.takeIf { it.account == account }
            val usable = old != null &&
                (if (renew) old !== seen else clock.now() < old.token.end - EARLY)
            when {
                account == null -> TokenState.SignedOut
                usable -> state(old.token)
                else -> {
                    kept.remove(profileId)
                    if (renew && old != null) play.clearToken(old.token.token)
                    askFor(profileId, account)
                }
            }
        }
    }

    override suspend fun signIn(): TokenState =
        lock.withLock { state(play.authorize(AuthRequest(null, GoogleScopes.SIGN_IN, chooseAccount = true))) }

    override suspend fun ask(profileId: String, scope: String): TokenState = lock.withLock {
        val account = accountOf(profileId) ?: return@withLock TokenState.SignedOut
        // The answer may hold this scope alone, so it never stands for the profile's token.
        kept.remove(profileId)
        state(play.authorize(AuthRequest(account, listOf(scope))))
    }

    // Whose answer this is is not known here, so nothing kept can be trusted.
    override suspend fun fromScreen(data: Intent?): TokenState = lock.withLock {
        kept.clear()
        state(play.fromScreen(data))
    }

    private suspend fun askFor(profileId: String, account: String): TokenState {
        val result = play.authorize(AuthRequest(account, GoogleScopes.SIGN_IN))
        if (result is AuthResult.Token) kept[profileId] = Kept(account, result)
        return state(result)
    }

    private fun state(result: AuthResult): TokenState = when (result) {
        is AuthResult.Token -> TokenState.Ok(result.token, result.scopes)
        is AuthResult.Screen -> TokenState.NeedsScreen(result.intent)
        is AuthResult.Unavailable -> TokenState.Unavailable(result.words)
        AuthResult.Offline -> TokenState.Offline
        AuthResult.Refused -> TokenState.SignedOut
    }
}

/**
 * Play services does not say when a token ends. It hands out its own saved one
 * for free, so ask it again after a few minutes.
 */
private val KEEP = 10.minutes.inWholeMilliseconds

/** Closed by the user: nothing to report. 12501 is `SIGN_IN_CANCELLED` of Google sign in. */
private val USER_CLOSED = setOf(CommonStatusCodes.CANCELED, 12501)

class PlayClientAuth(context: Context, private val clock: Clock = DeviceClock) : PlayAuth {
    private val context = context.applicationContext
    private val client by lazy { Identity.getAuthorizationClient(this.context) }

    /** The status code of the last failure that was not the user's doing, for the words on screen. */
    @Volatile
    var lastCode: Int? = null
        private set

    private fun hasPlay() = runCatching {
        GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
    }.getOrDefault(false)

    override suspend fun authorize(request: AuthRequest): AuthResult {
        lastCode = null
        if (!hasPlay()) return AuthResult.Unavailable(R.string.google_no_play)
        val builder = AuthorizationRequest.builder().setRequestedScopes(request.scopes.map(::Scope))
        request.account?.let { builder.setAccount(Account(it, "com.google")) }
        if (request.chooseAccount) builder.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT)
        return answer { client.authorize(builder.build()).await() }
    }

    override fun fromScreen(data: Intent?): AuthResult {
        lastCode = null
        if (data == null) return AuthResult.Refused
        return try {
            read(client.getAuthorizationResultFromIntent(data))
        } catch (e: ApiException) {
            failed(e)
        }
    }

    override suspend fun clearToken(token: String) {
        if (!hasPlay()) return
        try {
            client.clearToken(ClearTokenRequest.builder().setToken(token).build()).await()
        } catch (_: ApiException) {
            // The next ask gives the same token and Google turns it down again.
        }
    }

    private suspend fun answer(ask: suspend () -> AuthorizationResult): AuthResult = try {
        read(ask())
    } catch (e: ApiException) {
        failed(e)
    }

    private fun read(result: AuthorizationResult): AuthResult {
        val screen = result.pendingIntent
        val token = result.accessToken
        return when {
            result.hasResolution() && screen != null -> AuthResult.Screen(screen)
            token != null -> AuthResult.Token(token, result.grantedScopes.toSet(), clock.now() + KEEP)
            else -> AuthResult.Refused
        }
    }

    private fun failed(e: ApiException): AuthResult {
        lastCode = e.statusCode.takeUnless { it in USER_CLOSED }
        return told(e.statusCode)
    }

    private fun told(code: Int): AuthResult = when (code) {
        CommonStatusCodes.NETWORK_ERROR, CommonStatusCodes.TIMEOUT, CommonStatusCodes.INTERNAL_ERROR ->
            AuthResult.Offline
        CommonStatusCodes.API_NOT_CONNECTED -> AuthResult.Unavailable(R.string.google_no_play)
        CommonStatusCodes.DEVELOPER_ERROR -> AuthResult.Unavailable(R.string.google_not_set_up)
        else -> AuthResult.Refused
    }

    private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { waiting ->
        addOnCompleteListener(Runnable::run) { task ->
            val error = task.exception
            when {
                error != null -> waiting.resumeWithException(error)
                task.isCanceled -> waiting.resumeWithException(CancellationException())
                else -> waiting.resume(task.result)
            }
        }
    }
}
