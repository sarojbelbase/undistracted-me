package me.undistracted.app.settings.accounts

import android.app.PendingIntent
import android.content.Intent
import androidx.annotation.StringRes
import kotlin.coroutines.cancellation.CancellationException
import me.undistracted.app.R
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.Online

/** Words to show, with the number Google gave when it gave one. */
data class Message(@StringRes val words: Int, val code: Int? = null)

/** Where a sign-in stands. */
sealed interface SignInStep {
    data class Token(val token: String) : SignInStep {
        override fun toString() = "Token"
    }

    /** Google wants to show [intent]. Its answer goes to [GoogleSignIn.answer]. */
    data class Screen(val intent: PendingIntent) : SignInStep

    data class Failed(val message: Message) : SignInStep
}

/** Sign-in with the account list. Nothing it meets throws: a failure is words. */
class GoogleSignIn(private val tokens: GoogleTokens, private val online: Online, private val lastCode: () -> Int?) {
    suspend fun start(): SignInStep = if (!online.isOnline()) {
        SignInStep.Failed(Message(R.string.accounts_error_offline))
    } else {
        step { tokens.signIn() }
    }

    suspend fun answer(data: Intent?): SignInStep = step { tokens.fromScreen(data) }

    private suspend fun step(ask: suspend () -> TokenState): SignInStep = try {
        when (val state = ask()) {
            is TokenState.Ok -> SignInStep.Token(state.token)
            is TokenState.NeedsScreen -> SignInStep.Screen(state.intent)
            is TokenState.Unavailable -> failed(state.words)
            // Play services calls a wrong setup "internal error", which reads as no network.
            TokenState.Offline ->
                failed(if (online.isOnline()) R.string.accounts_error_other else R.string.accounts_error_offline)
            TokenState.SignedOut -> failed(if (lastCode() == null) R.string.accounts_error_canceled else R.string.accounts_error_other)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        failed(R.string.accounts_error_other)
    }

    private fun failed(words: Int) = SignInStep.Failed(Message(words, lastCode()))
}
