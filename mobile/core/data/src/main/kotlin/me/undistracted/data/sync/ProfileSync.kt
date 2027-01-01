package me.undistracted.data.sync

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.sync.Drive
import me.undistracted.sync.Paths

/** A profile and the address it signed in with. */
data class SyncAccount(val profileId: String, val email: String?) {
    override fun toString() = "SyncAccount($profileId)"
}

/** What [SyncEngine] needs of the profiles. */
interface SyncAccounts {
    /** The profile in use. */
    val active: Flow<SyncAccount>
    suspend fun current(): SyncAccount
    suspend fun account(profileId: String): String?
    suspend fun lastAt(profileId: String): Long?

    /** One round. Throws [me.undistracted.sync.SyncError]. */
    suspend fun round(profileId: String)

    /** The profiles with something that no round has sent yet. */
    suspend fun unsent(): List<String>
}

private const val LAST_AT = "sync.at"

class ProfileSync(
    private val profiles: ProfileRepo,
    private val first: FirstSync,
    private val now: () -> Long,
    private val drive: (profileId: String) -> Drive,
) : SyncAccounts {
    override val active: Flow<SyncAccount> =
        profiles.active.map { SyncAccount(it.id, it.signedIn) }.distinctUntilChanged()

    override suspend fun current() = profiles.current().let { SyncAccount(it.id, it.signedIn) }

    override suspend fun account(profileId: String) = profiles.accountOf(profileId)

    override suspend fun lastAt(profileId: String) = profiles.workspace(profileId).cache.get(LAST_AT)?.at

    override suspend fun round(profileId: String) {
        first.round(profileId, drive(profileId))
        profiles.workspace(profileId).cache.put(LAST_AT, "", now())
    }

    /** The profiles with something that no round has sent yet. */
    override suspend fun unsent(): List<String> = profiles.list()
        .filter { it.signedIn != null }
        .map { it.id }
        .filter { id ->
            profiles.workspace(id).sync.tx { tx -> Paths.SHARDS.any { tx.shard(it).let { s -> s.dirty != s.sent } } }
        }
}
