package me.undistracted.app.settings.accounts

import android.app.PendingIntent
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import me.undistracted.app.R
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.google.UserInfo
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.profile.SignIn
import me.undistracted.data.profile.SignInResult
import me.undistracted.data.sync.Point
import me.undistracted.data.sync.SyncEngine
import me.undistracted.data.sync.SyncState

data class AccountsState(
    /** The profile list is not read yet. */
    val loading: Boolean = true,
    /** The address of the profile in use, null when it is signed out. */
    val email: String? = null,
    val name: String? = null,
    val sync: SyncState = SyncState(),
    /** When this state was made, for "5m ago". */
    val now: Long = 0,
    val connecting: Boolean = false,
    val message: Message? = null,
    /** The sheet of earlier versions is open when this is not null. */
    val versions: List<Point>? = null,
    val restoring: Boolean = false,
    /** A screen of Google that waits to be started. */
    val screen: PendingIntent? = null,
)

sealed interface AccountsAct {
    data object Connect : AccountsAct
    data object Disconnect : AccountsAct
    data object SyncNow : AccountsAct
    data object ShowVersions : AccountsAct
    data object CloseVersions : AccountsAct
    data class Restore(val id: Long) : AccountsAct
    data object ScreenStarted : AccountsAct
    data object ScreenFailed : AccountsAct
    data class ScreenAnswer(val data: Intent?) : AccountsAct
}

/** What the model works with. */
class AccountsParts(
    val profiles: ProfileRepo,
    val signIn: GoogleSignIn,
    val user: suspend (token: String) -> Loadable<UserInfo>,
    val engine: SyncEngine,
    /** Start asking Drive while on screen: before the first account there was nothing to ask for. */
    val signedIn: () -> Unit,
    val now: () -> Long,
)

class AccountsModel(load: suspend () -> AccountsParts) : ViewModel() {
    private val shown = MutableStateFlow(AccountsState())
    val state: StateFlow<AccountsState> = shown.asStateFlow()

    private val parts = CompletableDeferred<AccountsParts>()

    init {
        viewModelScope.launch {
            val made = load()
            parts.complete(made)
            combine(made.profiles.active, made.engine.state) { profile, sync -> profile to sync }.collect { (profile, sync) ->
                shown.update {
                    val email = profile.signedIn
                    it.copy(
                        loading = false,
                        email = email,
                        name = profile.account?.name.takeIf { email != null },
                        sync = sync.copy(on = email != null),
                        now = made.now(),
                    )
                }
            }
        }
    }

    fun act(act: AccountsAct) {
        when (act) {
            AccountsAct.Connect -> if (!state.value.connecting) {
                shown.update { it.copy(connecting = true, message = null) }
                run { follow(signIn.start()) }
            }
            AccountsAct.ScreenStarted -> shown.update { it.copy(screen = null) }
            AccountsAct.ScreenFailed -> stop(Message(R.string.accounts_error_other))
            is AccountsAct.ScreenAnswer -> {
                shown.update { it.copy(connecting = true) }
                run { follow(signIn.answer(act.data)) }
            }
            AccountsAct.Disconnect -> run {
                profiles.signOut(profiles.current().id)
                shown.update { it.copy(message = null) }
            }
            AccountsAct.SyncNow -> run { engine.syncNow("button") }
            AccountsAct.ShowVersions -> run {
                val points = profiles.points(profiles.current().id).list()
                shown.update { it.copy(versions = points, message = null) }
            }
            AccountsAct.CloseVersions -> shown.update { it.copy(versions = null) }
            is AccountsAct.Restore -> if (!state.value.restoring) {
                shown.update { it.copy(restoring = true) }
                run {
                    val done = runCatching { profiles.points(profiles.current().id).restore(act.id) }.getOrDefault(false)
                    val words = if (done) R.string.accounts_versions_done else R.string.accounts_sync_failed
                    shown.update { it.copy(restoring = false, versions = null, message = Message(words)) }
                    if (done) engine.syncNow("restore")
                }
            }
        }
    }

    /** Whatever goes wrong is words on the page, never a closed app. */
    private fun run(block: suspend AccountsParts.() -> Unit) {
        viewModelScope.launch {
            try {
                parts.await().block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                shown.update { it.copy(restoring = false) }
                stop(Message(R.string.accounts_error_other))
            }
        }
    }

    private suspend fun AccountsParts.follow(step: SignInStep) {
        when (step) {
            is SignInStep.Screen -> shown.update { it.copy(screen = step.intent) }
            is SignInStep.Failed -> stop(step.message)
            is SignInStep.Token -> finish(step.token)
        }
    }

    private suspend fun AccountsParts.finish(token: String) {
        val answer = runCatching { user(token) }.getOrNull()
        val who = answer?.value
        if (who == null) {
            val offline = answer?.problem == Problem.Offline
            stop(Message(if (offline) R.string.accounts_error_offline else R.string.accounts_error_other))
            return
        }
        if (SignIn(profiles).finish(who) == SignInResult.TooMany) {
            stop(Message(R.string.accounts_error_too_many))
            return
        }
        stop(null)
        signedIn()
        engine.syncNow("sign-in")
    }

    private fun stop(message: Message?) = shown.update { it.copy(connecting = false, screen = null, message = message) }
}
