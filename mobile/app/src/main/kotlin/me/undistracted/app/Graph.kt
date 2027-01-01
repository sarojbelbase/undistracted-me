package me.undistracted.app

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.PlayClientAuth
import me.undistracted.data.google.PlayGoogleTokens
import me.undistracted.data.net.ApiClient
import me.undistracted.data.net.Online
import me.undistracted.data.net.SystemOnline
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.secret.KeystoreSecretBox
import me.undistracted.data.secret.SecretBox
import me.undistracted.data.store.AppDb
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace

/**
 * The one of each thing the app shares. All of it is made on first use, so
 * nothing is read before the first frame. [appDb] and what needs it read files:
 * their first use is off the main thread.
 */
class Graph(context: Context) {
    private val app = context.applicationContext

    val now: () -> Long = System::currentTimeMillis

    val online: Online by lazy { SystemOnline(app) }
    val api: ApiClient by lazy { ApiClient(online, BuildConfig.VERSION_NAME, app.cacheDir) }
    val appDb: AppDb by lazy { AppDb.open(app, now()).first }
    val deviceId: DeviceId by lazy { DeviceId(app) }

    // Asking for a sync after an edit comes with the sync engine.
    val profiles: ProfileRepo by lazy { ProfileRepo(app, appDb, deviceId, now, onEdited = {}) }
    val tokens: GoogleTokens by lazy { PlayGoogleTokens(PlayClientAuth(app), accountOf = profiles::accountOf) }
    val secrets: SecretBox by lazy { KeystoreSecretBox(app) }
    val look: LookStore by lazy { LookStore(app) }
    val features: List<FeatureEntry> get() = FeatureRegistry.all

    /** The workspace of the profile in use. */
    val workspace: Flow<Workspace>
        get() = flow { emitAll(profiles.active.map { profiles.workspace(it.id) }) }
            .distinctUntilChanged()
            .flowOn(Dispatchers.IO)
}

val Context.graph: Graph get() = (applicationContext as App).graph
