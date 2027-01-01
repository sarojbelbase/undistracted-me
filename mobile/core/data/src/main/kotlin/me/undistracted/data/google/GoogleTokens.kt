package me.undistracted.data.google

import android.app.PendingIntent
import android.content.Intent
import androidx.annotation.StringRes
import me.undistracted.sync.SyncError

/** Access tokens for Google. Kept in memory only: we store no Google token. */
interface GoogleTokens {
    /** Never shows anything. [renew] after a 401. */
    suspend fun token(profileId: String, renew: Boolean = false): TokenState

    /** The first time: Google shows its account list. */
    suspend fun signIn(): TokenState

    /** One more scope for the account of [profileId], as [GoogleScopes.GMAIL_LABELS]. */
    suspend fun ask(profileId: String, scope: String): TokenState

    /** What came back from the screen of [TokenState.NeedsScreen]. */
    suspend fun fromScreen(data: Intent?): TokenState
}

sealed interface TokenState {
    data class Ok(val token: String, val scopes: Set<String> = GoogleScopes.SIGN_IN.toSet()) : TokenState {
        fun allows(feature: GoogleFeature) = feature.scope in scopes

        override fun toString() = "Ok"
    }

    data object SignedOut : TokenState

    /** Only an open screen may start [intent]. In the background this is signed out. */
    data class NeedsScreen(val intent: PendingIntent) : TokenState

    /** Nothing is wrong with the account: try again later. */
    data object Offline : TokenState

    /** This phone or this build can not sign in. [words] says why. */
    data class Unavailable(@StringRes val words: Int) : TokenState
}

/** The token of [profileId] for [GoogleDrive]. */
fun GoogleTokens.driveToken(profileId: String) = DriveToken { renew ->
    when (val state = token(profileId, renew)) {
        is TokenState.Ok ->
            if (state.allows(GoogleFeature.Drive)) state.token else throw SyncError("no_access")
        TokenState.Offline -> throw SyncError("offline")
        TokenState.SignedOut, is TokenState.NeedsScreen, is TokenState.Unavailable -> null
    }
}
