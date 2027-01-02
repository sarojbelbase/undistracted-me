package me.undistracted.app

import android.content.Context
import android.util.Log
import java.util.UUID
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import me.undistracted.data.events.GOOGLE_EVENTS
import me.undistracted.data.google.GoogleDrive
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.PlayClientAuth
import me.undistracted.data.google.PlayGoogleTokens
import me.undistracted.data.google.driveToken
import me.undistracted.data.net.ApiClient
import me.undistracted.data.net.Online
import me.undistracted.data.net.SystemOnline
import me.undistracted.data.occasions.CONTACT_DAYS
import me.undistracted.data.occasions.OccasionsData
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.secret.KeystoreSecretBox
import me.undistracted.data.secret.SecretBox
import me.undistracted.data.store.AppDb
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.data.sync.FirstSync
import me.undistracted.data.sync.ProfileSync
import me.undistracted.data.sync.SyncEngine
import me.undistracted.data.work.Background
import me.undistracted.data.work.WorkPlan
import me.undistracted.data.tasks.TasksData
import me.undistracted.widgets.core.RepoWidgetSource
import me.undistracted.widgets.core.WidgetPusher

/** Minutes between runs of the shared job, until the setting for it is there. */
private const val REFRESH_MINUTES = 60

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

    /** For work that outlives a screen. A failure there never takes the app down. */
    val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Default +
            CoroutineExceptionHandler { _, e -> Log.w("Um", "background work failed: ${e.javaClass.name}") },
    )

    val plan: WorkPlan by lazy { WorkPlan(app) }
    val profiles: ProfileRepo by lazy {
        ProfileRepo(app, appDb, deviceId, now, onEdited = { engine.edited(it) }, onAccount = ::accountChanged)
            // Whoever asks for the profiles reads records, so the look can be followed now.
            .also { scope.launch { lookSource.watch() } }
    }
    val play: PlayClientAuth by lazy { PlayClientAuth(app) }
    val tokens: GoogleTokens by lazy { PlayGoogleTokens(play, accountOf = profiles::accountOf) }
    private val accounts: ProfileSync by lazy {
        ProfileSync(profiles, FirstSync(profiles, now, ::newId), now) { GoogleDrive(api, tokens.driveToken(it)) }
    }

    /** The engine once something needed it, so the main thread never has to make it. */
    @Volatile private var made: SyncEngine? = null
    val engine: SyncEngine by lazy { SyncEngine(accounts, scope, now, SystemOnline(app).back()) { plan.editSync() }.also { made = it } }

    val widgetPusher: WidgetPusher by lazy {
        WidgetPusher(app, RepoWidgetSource({ appDb.bindings() }, { profiles }, look::own), scope)
    }

    val background: Background by lazy {
        Background(
            sync = { engine.sync(it) },
            shown = {
                withContext(Dispatchers.IO) {
                    if (hasRecords()) appDb.bindings().all().map { it.profileId }.distinct() else emptyList()
                }
            },
            unsent = { accounts.unsent() },
            // Features bring their own with their data.
            refreshers = {
                withContext(Dispatchers.IO) {
                    if (!hasRecords()) return@withContext emptyList()
                    val ids = appDb.bindings().all().map { it.profileId } + profiles.current().id
                    // Google tasks are asked for only with an account.
                    ids.distinct().filter { profiles.accountOf(it) != null }
                        .flatMap {
                            val ws = profiles.workspace(it)
                            TasksData.refreshers(ws) + OccasionsData.refreshers(ws)
                        }
                }
            },
            now = now,
            flush = { widgetPusher.flush() },
        )
    }

    /** A new install has no records, so nothing is opened for it here. */
    suspend fun startWidgets() = widgetPusher.start(now = hasRecords())

    private val planning = Mutex()

    /** The hourly job runs only while a widget is placed or an account is signed in. */
    suspend fun planJobs(): Unit = withContext(Dispatchers.IO) {
        planning.withLock {
            // A phone that refuses the job still has a working app.
            runCatching {
                val wanted = hasRecords() &&
                    (appDb.bindings().all().isNotEmpty() || profiles.list().any { it.signedIn != null })
                plan.apply(REFRESH_MINUTES.takeIf { wanted })
            }.onFailure { Log.w("Um", "no background job: ${it.javaClass.name}") }
        }
    }

    /** What was fetched for an account goes with it. */
    private suspend fun accountChanged(id: String) {
        if (profiles.get(id) != null && profiles.accountOf(id) == null) {
            val ws = profiles.workspace(id)
            TasksData.google(ws)?.clear()
            ws.cache.remove(GOOGLE_EVENTS)
            ws.cache.remove(CONTACT_DAYS)
        }
        widgetPusher.flush()
        planJobs()
    }

    private fun newId() = UUID.randomUUID().toString().replace("-", "").take(12)

    /** False until something was written: a new install has nothing to sync. */
    private fun hasRecords() = app.getDatabasePath("app.db").exists()

    private val screen = Any()
    private var onScreen = false

    /** The app came on screen. */
    fun shown() {
        synchronized(screen) { onScreen = true }
        scope.launch(Dispatchers.IO) { if (hasRecords()) syncOnScreen() }
    }

    /** Ask Drive now and then while the app is on screen. */
    fun syncOnScreen() {
        val engine = engine
        synchronized(screen) { if (onScreen) engine.visible(true) }
    }

    fun hidden() {
        synchronized(screen) {
            onScreen = false
            made?.visible(false)
        }
    }

    fun touched() {
        made?.touched()
    }

    val secrets: SecretBox by lazy { KeystoreSecretBox(app) }
    val look: LookStore by lazy { LookStore(app) }
    val lookSource: LookSource by lazy { LookSource(look, scope, workspace) { widgetPusher.flush() } }
    val features: List<FeatureEntry> by lazy { FeatureRegistry.all + debugFeatures() }

    /** The workspace of the profile in use. */
    val workspace: Flow<Workspace>
        get() = flow { emitAll(profiles.active.map { profiles.workspace(it.id) }) }
            .distinctUntilChanged()
            .flowOn(Dispatchers.IO)
}

val Context.graph: Graph get() = (applicationContext as App).graph
