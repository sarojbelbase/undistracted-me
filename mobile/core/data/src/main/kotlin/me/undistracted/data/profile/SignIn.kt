package me.undistracted.data.profile

import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.google.UserInfo
import me.undistracted.model.shared.Shared
import me.undistracted.sync.Drive
import me.undistracted.sync.JsJson
import me.undistracted.sync.Merge
import me.undistracted.sync.Reg
import me.undistracted.sync.Regs

sealed interface SignInResult {
    /** The profile in use has this account now, or had it already. */
    data class Linked(val profileId: String) : SignInResult

    /** A new profile was made for the account and is in use. Its first sync joins the account. */
    data class Joined(val profileId: String) : SignInResult

    /** Another profile has this account: it is in use now. No record moved. */
    data class SwitchedTo(val profileId: String) : SignInResult

    /** A new account and 8 profiles already. Nothing changed. */
    data object TooMany : SignInResult
}

/** What to do with an account that has just signed in. Needs no network. */
class SignIn(private val profiles: ProfileRepo) {
    suspend fun finish(user: UserInfo): SignInResult {
        val result = link(user)
        val id = when (result) {
            is SignInResult.Linked -> result.profileId
            is SignInResult.Joined -> result.profileId
            is SignInResult.SwitchedTo -> result.profileId
            SignInResult.TooMany -> null
        }
        if (id != null) profiles.accountChanged(id)
        return result
    }

    private suspend fun link(user: UserInfo): SignInResult = profiles.changing {
        val account = Account(user.email.trim(), user.name.ifBlank { null }, user.picture)
        val items = list()
        val active = current()
        val owner = if (sameAccount(active.account, account)) active else items.firstOrNull { sameAccount(it.account, account) }
        when {
            owner != null -> {
                put(owner.copy(account = account, signedOut = false))
                if (owner.id == active.id) {
                    SignInResult.Linked(owner.id)
                } else {
                    activate(owner.id)
                    SignInResult.SwitchedTo(owner.id)
                }
            }
            // A profile, and its database, belong to one account for good.
            active.account == null && bind(active.id, account.email) -> {
                put(active.copy(account = account, signedOut = false))
                SignInResult.Linked(active.id)
            }
            else -> {
                val made = add(suggestLook(account, items), account, guessed = true)
                if (made == null) {
                    SignInResult.TooMany
                } else {
                    activate(made.id)
                    SignInResult.Joined(made.id)
                }
            }
        }
    }
}

/** What an account chose on another device. `null` where it chose nothing. */
data class KnownLook(val name: String? = null, val color: String? = null, val icon: String? = null)

private val SETUP = Regex("""um5\.[a-z0-9]+\.setup\.json""")

/** The name, colour and icon in the files of an account. Empty when Drive does not answer in time. */
suspend fun lookFromDrive(drive: Drive): KnownLook = withTimeoutOrNull(5.seconds) {
    try {
        var all: Regs = emptyMap()
        for (file in drive.list().filter { SETUP.matches(it.name) }) {
            val data = JsJson.parse(drive.read(file.id) ?: continue) as? JsonObject
            val regs = data?.get("regs") as? JsonObject ?: continue
            all = Merge.join(
                all,
                buildMap {
                    for ((path, raw) in regs) {
                        if (path.startsWith("p/") && raw is JsonArray && raw.firstOrNull() is JsonPrimitive) put(path, Reg(raw))
                    }
                },
            )
        }
        fun value(path: String) = (all[path]?.value as? JsonPrimitive)?.takeIf { it.isString }?.content
        val rules = Shared.profiles
        KnownLook(
            value("p/name")?.take(rules.maxName),
            value("p/color")?.takeIf { it in rules.colors },
            value("p/icon")?.takeIf { it in rules.icons },
        )
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        KnownLook()
    }
} ?: KnownLook()
