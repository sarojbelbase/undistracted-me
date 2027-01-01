package me.undistracted.app.settings.synccheck

import android.app.PendingIntent
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import me.undistracted.app.R
import me.undistracted.app.settings.accounts.GoogleSignIn
import me.undistracted.app.settings.accounts.Message
import me.undistracted.app.settings.accounts.SignInStep
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveFile
import me.undistracted.sync.SyncError

private const val OURS = "um5."

/** The names of the old sync, as in app/sync/legacy.js. */
private val OLD = Regex("""undistracted-me-(sync(-v4-[a-z]+)?|note-.+)\.json""")

data class SyncCheckState(
    val busy: Boolean = false,
    /** The `um5.*` files, by name. Null before the first look. */
    val files: List<DriveFile>? = null,
    val oldOnly: Boolean = false,
    val message: Message? = null,
    val screen: PendingIntent? = null,
)

sealed interface SyncCheckAct {
    data object SignIn : SyncCheckAct
    data object ScreenStarted : SyncCheckAct
    data object ScreenFailed : SyncCheckAct
    data class ScreenAnswer(val data: Intent?) : SyncCheckAct
}

class SyncCheckParts(
    val signIn: GoogleSignIn,
    /** Drive with this token. Only `list` is ever called. */
    val drive: (token: String) -> Drive,
)

/** Signs in and lists. It links no profile, so nothing syncs and nothing is written. */
class SyncCheckModel(load: suspend () -> SyncCheckParts) : ViewModel() {
    private val shown = MutableStateFlow(SyncCheckState())
    val state: StateFlow<SyncCheckState> = shown.asStateFlow()

    private val parts = CompletableDeferred<SyncCheckParts>()

    init {
        viewModelScope.launch { parts.complete(load()) }
    }

    fun act(act: SyncCheckAct) {
        when (act) {
            SyncCheckAct.SignIn -> if (!state.value.busy) {
                shown.value = SyncCheckState(busy = true)
                run { follow(signIn.start()) }
            }
            SyncCheckAct.ScreenStarted -> shown.update { it.copy(screen = null) }
            SyncCheckAct.ScreenFailed -> stop(Message(R.string.accounts_error_other))
            is SyncCheckAct.ScreenAnswer -> {
                shown.update { it.copy(busy = true) }
                run { follow(signIn.answer(act.data)) }
            }
        }
    }

    private fun run(block: suspend SyncCheckParts.() -> Unit) {
        viewModelScope.launch { parts.await().block() }
    }

    private suspend fun SyncCheckParts.follow(step: SignInStep) {
        when (step) {
            is SignInStep.Screen -> shown.update { it.copy(screen = step.intent) }
            is SignInStep.Failed -> stop(step.message)
            is SignInStep.Token -> look(drive(step.token))
        }
    }

    private suspend fun look(drive: Drive) {
        try {
            val all = drive.list()
            val ours = all.filter { it.name.startsWith(OURS) }.sortedBy { it.name }
            shown.value = SyncCheckState(files = ours, oldOnly = ours.isEmpty() && all.any { OLD.matches(it.name) })
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            stop(
                Message(
                    when ((e as? SyncError)?.code) {
                        "offline" -> R.string.accounts_error_offline
                        "no_access" -> R.string.accounts_sync_no_access
                        "signed_out" -> R.string.accounts_sync_signed_out
                        else -> R.string.accounts_error_other
                    },
                ),
            )
        }
    }

    private fun stop(message: Message) {
        shown.value = SyncCheckState(message = message)
    }
}
