package me.undistracted.data.profile

import android.content.Context
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.google.accountId
import me.undistracted.data.store.AppDb
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.MetaRow
import me.undistracted.data.store.ProfileRow
import me.undistracted.data.store.Workspace
import me.undistracted.data.store.WorkspaceDb
import me.undistracted.data.sync.Points
import me.undistracted.model.shared.Shared
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths

// The list of profiles, app/profiles/registry.js and account.js. A profile is one Google
// account and the records that go with it, in its own database.

private val rules get() = Shared.profiles

/** What the first profile was called before. A stored one that still is follows. */
private const val OLD_HOME_NAME = "Lotus"

/** The account id a database belongs to. Once there it never changes. */
private const val ACCOUNT = "account"

data class Account(val email: String, val name: String? = null, val picture: String? = null) {
    override fun toString() = "Account"
}

data class Profile(
    val id: String,
    val name: String,
    val color: String,
    val icon: String,
    val home: Boolean,
    /** The look is our suggestion, nobody chose it. It is not written to the account. */
    val guessed: Boolean,
    val createdAt: Long,
    /** Whose it is. Stays after signing out. */
    val account: Account?,
    val signedOut: Boolean = false,
) {
    /** The address to sync with, or null: no account or signed out. */
    val signedIn: String? get() = account?.email?.takeUnless { signedOut }
}

data class Registry(val activeId: String, val items: List<Profile>)

data class Look(val name: String, val color: String, val icon: String)

private fun text(value: String?, max: Int) = value.orEmpty().trim().take(max)

private fun cleanAccount(email: String?, name: String?, picture: String?): Account? {
    val address = text(email, 254).ifEmpty { return null }
    return Account(address, text(name, 120).ifEmpty { null }, text(picture, 2048).ifEmpty { null })
}

fun cleanProfile(raw: ProfileRow, index: Int = 0): Profile? {
    val id = text(raw.id, 64).ifEmpty { return null }
    val home = id == rules.homeId
    return Profile(
        id = id,
        name = text(raw.name, rules.maxName).ifEmpty { if (home) rules.homeName else "Profile" },
        color = raw.color.takeIf { it in rules.colors } ?: rules.colors[index % rules.colors.size],
        icon = raw.icon.takeIf { it in rules.icons } ?: "person",
        home = home,
        guessed = raw.guessed,
        createdAt = raw.createdAt,
        account = cleanAccount(raw.email, raw.accountName, raw.picture),
        signedOut = raw.signedOut,
    )
}

private fun homeProfile() =
    Profile(rules.homeId, rules.homeName, "Rose", "lotus", home = true, guessed = false, createdAt = 0, account = null)

/** Any stored rows in, a usable list out: the home profile always exists. */
fun cleanRegistry(rows: List<ProfileRow>): Registry {
    val items = mutableListOf<Profile>()
    for (row in rows) {
        val profile = cleanProfile(row, items.size) ?: continue
        if (items.none { it.id == profile.id }) items += profile
    }
    if (items.none { it.home }) items.add(0, homeProfile())
    val at = items.indexOfFirst { it.home }
    if (items[at].name == OLD_HOME_NAME) {
        val taken = items.any { !it.home && it.name.equals(rules.homeName, ignoreCase = true) }
        items[at] = items[at].copy(name = if (taken) "Home" else rules.homeName)
    }
    val active = rows.firstOrNull { row -> row.active && items.any { it.id == row.id } }?.id ?: rules.homeId
    return Registry(active, items)
}

/** Google addresses are the same whatever their case. */
fun sameAccount(a: Account?, b: Account?): Boolean = a != null && b != null && a.email.equals(b.email, ignoreCase = true)

private val PERSONAL_HOSTS = setOf("gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com")

/** A first guess at name, colour and icon: the user changes it or presses on. */
fun suggestLook(account: Account, profiles: List<Profile>): Look {
    val personal = account.email.substringAfter('@', "").lowercase() in PERSONAL_HOSTS
    val taken = profiles.mapTo(mutableSetOf()) { it.name.lowercase() }
    val names = listOf(if (personal) "Personal" else "Work", account.name?.substringBefore(' '), account.email.substringBefore('@'))
    val name = names.firstOrNull { !it.isNullOrEmpty() && it.lowercase() !in taken }.orEmpty()
    val used = profiles.mapTo(mutableSetOf()) { it.color }
    return Look(
        name = name.take(rules.maxName),
        color = rules.colors.firstOrNull { it !in used } ?: rules.colors[0],
        icon = if (personal) "person" else "briefcase",
    )
}

private fun Profile.row(active: Boolean) = ProfileRow(
    id, name, color, icon, home, guessed, createdAt,
    account?.email, account?.name, account?.picture, active, signedOut,
)

/**
 * The profiles of this phone and their workspaces. One instance for the app.
 *
 * [onEdited] is called after an edit in a profile, to ask for a sync. [onAccount] is called
 * after a profile signs in or out or is removed.
 */
class ProfileRepo(
    context: Context,
    private val db: AppDb,
    private val deviceId: DeviceId,
    private val now: () -> Long,
    private val onEdited: (profileId: String) -> Unit = {},
    private val onAccount: suspend (profileId: String) -> Unit = {},
) {
    private val context = context.applicationContext

    /** Guards the list and the open workspaces. Not re-entrant. */
    private val lock = Mutex()
    private val open = ConcurrentHashMap<String, Opened>()
    private val locks = ConcurrentHashMap<String, Mutex>()

    private class Opened(val workspace: Workspace, val points: Points)

    private val rows: Flow<Registry> = db.profiles().watch().map(::cleanRegistry).flowOn(Dispatchers.IO)

    val all: Flow<List<Profile>> = rows.map { it.items }.distinctUntilChanged()

    val active: Flow<Profile> = rows.map { r -> r.items.first { it.id == r.activeId } }.distinctUntilChanged()

    suspend fun list(): List<Profile> = read().items

    suspend fun current(): Profile = read().let { r -> r.items.first { it.id == r.activeId } }

    suspend fun get(id: String): Profile? = list().firstOrNull { it.id == id }

    /** For `PlayGoogleTokens`: the address a profile is signed in with. */
    suspend fun accountOf(id: String): String? = get(id)?.signedIn

    /** Stop asking Google for this profile. Its records and its account stay. */
    suspend fun signOut(id: String) {
        changing { read().items.firstOrNull { it.id == id }?.let { put(it.copy(signedOut = true)) } }
        accountChanged(id)
    }

    /** Not under the lock: what listens reads profiles. */
    internal suspend fun accountChanged(id: String) = onAccount(id)

    /**
     * A new profile for [account], or the one that has it already. `null` when there are 8.
     * It does not become the active one.
     */
    suspend fun create(name: String, color: String, icon: String, account: Account, guessed: Boolean = false): Profile? =
        changing { add(Look(name, color, icon), account, guessed) }

    /** Make [id] the profile in use. Nothing is parked or copied. */
    suspend fun open(id: String): Boolean = changing { activate(id) }

    /** The user's own choice of name, colour and icon: it goes to the account. */
    suspend fun edit(id: String, name: String, color: String, icon: String) {
        val profile = changing {
            val old = read().items.firstOrNull { it.id == id } ?: return@changing null
            val next = cleanProfile(old.row(false).copy(name = name, color = color, icon = icon, guessed = false))
                ?: return@changing null
            put(next)
            next
        } ?: return
        writeLook(workspace(id), profile)
    }

    /** Remove a profile and its records from this phone. Its Google Drive copy stays. */
    suspend fun remove(id: String): Boolean {
        if (id == rules.homeId) return false
        val removed = locked(id) {
            changing {
                val registry = read()
                if (registry.items.none { it.id == id }) return@changing false
                if (registry.activeId == id) activate(rules.homeId)
                withContext(Dispatchers.IO) {
                    open.remove(id)?.workspace?.close()
                    db.profiles().delete(id)
                    val name = WorkspaceDb.name(id)
                    context.databaseList().filter { it == name || it.startsWith("$name.broken-") }
                        .forEach { context.deleteDatabase(it) }
                    Points.folder(context, id).deleteRecursively()
                }
                true
            }
        }
        if (removed) accountChanged(id)
        return removed
    }

    /** The one workspace of a profile. Fails for a profile that is not there. */
    suspend fun workspace(id: String): Workspace = opened(id).workspace

    suspend fun points(id: String): Points = opened(id).points

    /** One round or removal of a profile at a time. Not re-entrant. */
    suspend fun <T> locked(id: String, block: suspend () -> T): T = locks.getOrPut(id) { Mutex() }.withLock { block() }

    fun close() {
        open.values.forEach { it.workspace.close() }
        open.clear()
    }

    /** Take name, colour and icon from the registers, as they arrived with sync. */
    internal suspend fun takeLook(id: String) {
        val regs = workspace(id).regs.tableNow("p")
        fun value(field: String): String? {
            val path = Paths.of("p", field)
            val reg = regs[path]?.takeIf { Merge.isLive(path, it) } ?: return null
            return (reg.value as? JsonPrimitive)?.takeIf { it.isString }?.content
        }
        val name = text(value("name"), rules.maxName).ifEmpty { null }
        val color = value("color")?.takeIf { it in rules.colors }
        val icon = value("icon")?.takeIf { it in rules.icons }
        if (name == null && color == null && icon == null) return
        changing {
            val old = read().items.firstOrNull { it.id == id } ?: return@changing
            val next = old.copy(
                name = name ?: old.name,
                color = color ?: old.color,
                icon = icon ?: old.icon,
                guessed = old.guessed && name == null,
            )
            if (next != old) put(next)
        }
    }

    /** Ask for a sync of [id], for a change that did not go through [Workspace.edits]. */
    internal fun edited(id: String) = onEdited(id)

    // What follows is for the callers that hold the lock.

    internal suspend fun <T> changing(block: suspend ProfileRepo.() -> T): T = lock.withLock { block() }

    /** Is the database of [id] free to be used with this address, and then it is bound to it. */
    internal suspend fun bind(id: String, email: String): Boolean {
        val ws = openLocked(id).workspace
        val account = accountId(email)
        return withContext(Dispatchers.IO) {
            ws.db.runInTransaction<Boolean> {
                val bound = ws.db.sync().meta(ACCOUNT)
                if (bound == null) ws.db.sync().setMeta(MetaRow(ACCOUNT, account))
                bound == null || bound == account
            }
        }
    }

    internal suspend fun activate(id: String): Boolean = withContext(Dispatchers.IO) {
        db.runInTransaction<Boolean> {
            val items = stored().items
            val found = items.any { it.id == id }
            if (found) items.forEach { db.profiles().put(it.row(it.id == id)) }
            found
        }
    }

    internal suspend fun put(profile: Profile) = withContext(Dispatchers.IO) {
        db.runInTransaction { db.profiles().put(profile.row(stored().activeId == profile.id)) }
    }

    internal suspend fun add(look: Look, account: Account, guessed: Boolean): Profile? {
        val items = read().items
        items.firstOrNull { sameAccount(it.account, account) }?.let { return it }
        if (items.size >= rules.maxProfiles) return null
        // The id comes from the address. One in use or left by another account is passed over.
        val base = accountId(account.email)
        var id = base
        var n = 2
        while (items.any { it.id == id }) id = "$base-${n++}"
        val row = ProfileRow(
            id, look.name, look.color, look.icon, home = false, guessed = guessed, createdAt = now(),
            email = account.email, accountName = account.name, picture = account.picture, active = false,
        )
        val profile = cleanProfile(row, items.size) ?: return null
        put(profile)
        if (!bind(id, account.email)) {
            forget(id)
            return null
        }
        if (!guessed) writeLook(openLocked(profile.id).workspace, profile)
        return profile
    }

    private suspend fun forget(id: String) = withContext(Dispatchers.IO) {
        open.remove(id)?.workspace?.close()
        db.profiles().delete(id)
    }

    private suspend fun writeLook(workspace: Workspace, profile: Profile) = workspace.edits.edit {
        put(Paths.of("p", "name"), JsonPrimitive(profile.name))
        put(Paths.of("p", "color"), JsonPrimitive(profile.color))
        put(Paths.of("p", "icon"), JsonPrimitive(profile.icon))
    }

    private suspend fun read(): Registry = withContext(Dispatchers.IO) { db.runInTransaction<Registry> { stored() } }

    /** The list as stored, with the home profile written when it is not there. */
    private fun stored(): Registry {
        val rows = db.profiles().all()
        val registry = cleanRegistry(rows)
        if (rows.none { it.id == rules.homeId }) {
            db.profiles().put(registry.items.first { it.home }.row(registry.activeId == rules.homeId))
        }
        return registry
    }

    private suspend fun opened(id: String): Opened = open[id] ?: lock.withLock { openLocked(id) }

    /** Checked and opened under the lock [remove] takes, so a removed profile gets no new database. */
    private suspend fun openLocked(id: String): Opened {
        open[id]?.let { return it }
        check(get(id) != null) { "no such profile" }
        return withContext(Dispatchers.IO) {
            synchronized(open) {
                open.getOrPut(id) {
                    lateinit var points: Points
                    val workspace = Workspace.open(context, id, deviceId, now, { points.keep(it) }, { onEdited(id) })
                    points = Points(context, workspace, now)
                    Opened(workspace, points)
                }
            }
        }
    }
}
