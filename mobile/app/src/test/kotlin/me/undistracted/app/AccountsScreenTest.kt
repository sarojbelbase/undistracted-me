package me.undistracted.app

import android.app.PendingIntent
import android.content.Intent
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.settings.accounts.AccountsAct
import me.undistracted.app.settings.accounts.AccountsModel
import me.undistracted.app.settings.accounts.AccountsParts
import me.undistracted.app.settings.accounts.AccountsScreen
import me.undistracted.app.settings.accounts.AccountsState
import me.undistracted.app.settings.accounts.GoogleSignIn
import me.undistracted.app.settings.accounts.Message
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.google.TokenState
import me.undistracted.data.google.UserInfo
import me.undistracted.data.profile.ProfileRepo
import me.undistracted.data.store.AppDb
import me.undistracted.data.store.DeviceId
import me.undistracted.data.sync.FirstSync
import me.undistracted.data.sync.Point
import me.undistracted.data.sync.ProfileSync
import me.undistracted.data.sync.SyncEngine
import me.undistracted.data.sync.SyncState
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val NOW = 1_798_761_600_000
private const val EMAIL = "test@example.com"

private fun signedIn(sync: SyncState = SyncState(on = true, lastAt = NOW - 5 * 60_000)) =
    AccountsState(loading = false, email = EMAIL, name = "Test Person", sync = sync, now = NOW)

private val SIGNED_OUT = AccountsState(loading = false, now = NOW)

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class AccountsScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var state by mutableStateOf(SIGNED_OUT)
    private var dark by mutableStateOf(false)
    private val acts = mutableListOf<AccountsAct>()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val store = ViewModelStore()
    private var db: AppDb? = null
    private var profiles: ProfileRepo? = null

    @After
    fun close() {
        store.clear()
        scope.cancel()
        shadowOf(Looper.getMainLooper()).idle()
        profiles?.close()
        db?.close()
    }

    private fun show(first: AccountsState) {
        state = first
        compose.setContent { UmTheme(Look.of(null), dark) { Page { AccountsScreen(state, acts::add) {} } } }
    }

    private fun picture(name: String) = compose.onRoot().captureRoboImage(
        "src/test/pictures/accounts-$name.png",
        RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
    )

    @Test
    fun everyStateOfSyncHasItsWords() {
        show(SIGNED_OUT)
        compose.onNodeWithText("Only on this device").assertExists()
        compose.onNodeWithText("Connect Google to have the same setup on every device").assertExists()

        val last = NOW - 5 * 60_000
        val cases = listOf(
            SyncState(on = true) to "Syncing…",
            SyncState(on = true, syncing = true) to "Syncing…",
            SyncState(on = true, syncing = true, lastAt = last) to "Synced 5m ago",
            SyncState(on = true, lastAt = NOW) to "Synced just now",
            SyncState(on = true, lastAt = NOW - 3 * 3_600_000) to "Synced 3h ago",
            SyncState(on = true, lastAt = NOW - 2 * 86_400_000) to "Synced 2d ago",
            SyncState(on = true, problem = Problem.Offline) to "Offline. Your changes will sync later.",
            SyncState(on = true, problem = Problem.Failed) to "Could not sync. It will try again soon.",
            SyncState(on = true, problem = Problem.SignedOut) to "Google signed you out. Sign in to sync again.",
            SyncState(on = true, problem = Problem.NoScope) to "Google Drive is not allowed. Sign in again and allow it.",
            SyncState(on = true, problem = Problem.Full) to "Your Google Drive is full. Free some space to sync.",
            SyncState(on = true, problem = Problem.Newer) to "Another device has a newer version. Update the app to sync.",
            SyncState(on = true, problem = Problem.LegacyOnly) to
                "Update Undistracted Me on your computer and open a new tab, then sync again.",
        )
        for ((sync, words) in cases) {
            state = signedIn(sync)
            compose.onNodeWithText(words).assertExists()
        }
    }

    @Test
    fun buttonsActAndHaveNames() {
        show(signedIn())
        compose.onNodeWithContentDescription("Disconnect Google").performClick()
        compose.onNodeWithText("Sync now").performClick()
        compose.onNodeWithText("See versions").performClick()
        assertEquals(listOf(AccountsAct.Disconnect, AccountsAct.SyncNow, AccountsAct.ShowVersions), acts)
        compose.onNodeWithContentDescription("Back").assert(hasClickAction())

        state = signedIn(SyncState(on = true, syncing = true))
        compose.onNodeWithText("Sync now").assertIsNotEnabled()
        acts.clear()
        state = signedIn(SyncState(on = true, problem = Problem.SignedOut))
        compose.onNodeWithText("Sign in").performClick()
        assertEquals(listOf<AccountsAct>(AccountsAct.Connect), acts)
    }

    @Test
    fun signedOutLocksTheVersions() {
        show(SIGNED_OUT)
        compose.onNodeWithContentDescription("Earlier versions: locked. Connect Google first").assertExists()
        compose.onNodeWithText("Sync now").assertDoesNotExist()
        compose.onNodeWithContentDescription("Connect Google").performClick()
        assertEquals(listOf<AccountsAct>(AccountsAct.Connect), acts)
    }

    @Test
    fun goingBackTakesASecondTap() {
        show(signedIn().copy(versions = listOf(Point(NOW, "daily"))))
        compose.onNodeWithText("Start of the day").assertExists()
        compose.onNode(hasText("Go back") and hasClickAction()).performClick()
        assertTrue(acts.isEmpty())
        compose.onNodeWithText("Tap again to confirm").performClick()
        assertEquals(listOf<AccountsAct>(AccountsAct.Restore(NOW)), acts)
    }

    private fun model(tokens: FakeTokens, drive: MemoryDrive = MemoryDrive(), user: Loadable<UserInfo> = someone()): AccountsModel {
        val context = testContext()
        context.online()
        val appDb = AppDb.open(context, NOW).first.also { db = it }
        var ids = 0
        val repo = ProfileRepo(context, appDb, DeviceId(context), { NOW }).also { profiles = it }
        val accounts = ProfileSync(repo, FirstSync(repo, { NOW }, { "n${++ids}" }), { NOW }) { drive }
        val parts = AccountsParts(
            repo,
            GoogleSignIn(tokens, { true }) { null },
            { user },
            SyncEngine(accounts, scope, { NOW }, kotlinx.coroutines.flow.emptyFlow()) {},
            {},
            { NOW },
        )
        val model = ViewModelProvider(store, viewModelFactory { initializer { AccountsModel { parts } } })[AccountsModel::class.java]
        return model.also { until(it) { s -> !s.loading } }
    }

    private fun someone() = Loadable(UserInfo("Test Person", EMAIL, null), NOW, null)

    // The rule does not run the main looper when it shows nothing.
    private fun until(model: AccountsModel, check: (AccountsState) -> Boolean) {
        val end = System.currentTimeMillis() + 10_000
        while (!check(model.state.value)) {
            check(System.currentTimeMillis() < end) { "still ${model.state.value}" }
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(10)
        }
    }

    @Test
    fun signsInSyncsAndSignsOut() {
        val drive = MemoryDrive()
        val model = model(FakeTokens(), drive)
        runBlocking { profiles!!.workspace("home").edits.edit { put("tk/1", JsonObject(mapOf("id" to JsonPrimitive("1")))) } }
        model.act(AccountsAct.Connect)
        until(model) { it.email == EMAIL && it.sync.lastAt != null && !it.connecting }
        assertTrue(drive.writes > 0)

        model.act(AccountsAct.Disconnect)
        until(model) { it.email == null && !it.sync.on }
        runBlocking { assertNull(profiles!!.accountOf("home")) }

        model.act(AccountsAct.Connect)
        until(model) { it.email == EMAIL && !it.connecting && !it.sync.syncing }
    }

    @Test
    fun aFailureIsPlainWordsAndNothingChanges() {
        val tokens = FakeTokens(TokenState.SignedOut)
        val model = model(tokens)
        model.act(AccountsAct.Connect)
        until(model) { it.message == Message(R.string.accounts_error_canceled) && !it.connecting }
        tokens.answer = TokenState.Offline
        model.act(AccountsAct.Connect)
        until(model) { it.message == Message(R.string.accounts_error_other) }
        tokens.answer = TokenState.Unavailable(me.undistracted.data.R.string.google_not_set_up)
        model.act(AccountsAct.Connect)
        until(model) { it.message?.words == me.undistracted.data.R.string.google_not_set_up }
        assertNull(model.state.value.email)
    }

    @Test
    fun aNameThatCanNotBeReadSaysSo() {
        val model = model(FakeTokens(), user = Loadable(null, null, Problem.Failed))
        model.act(AccountsAct.Connect)
        until(model) { it.message == Message(R.string.accounts_error_other) && !it.connecting }
        assertNull(model.state.value.email)
    }

    @Test
    fun goesThroughTheScreenOfGoogle() {
        val intent = PendingIntent.getActivity(testContext(), 0, Intent("x"), PendingIntent.FLAG_IMMUTABLE)
        val model = model(FakeTokens(TokenState.NeedsScreen(intent), fromScreen = TokenState.Ok("t")))
        model.act(AccountsAct.Connect)
        until(model) { it.screen == intent }
        model.act(AccountsAct.ScreenStarted)
        model.act(AccountsAct.ScreenAnswer(Intent()))
        until(model) { it.email == EMAIL && !it.connecting && it.sync.lastAt != null && !it.sync.syncing }
    }

    @Test
    fun showsAndRestoresAnEarlierVersion() {
        val model = model(FakeTokens())
        model.act(AccountsAct.Connect)
        until(model) { it.email == EMAIL && it.sync.lastAt != null }
        runBlocking {
            val ws = profiles!!.workspace("home")
            val task = { text: String -> JsonObject(mapOf("id" to JsonPrimitive("1"), "text" to JsonPrimitive(text))) }
            ws.edits.edit { put("tk/1", task("before")) }
            profiles!!.points("home").keep("restore")
            ws.edits.edit { put("tk/1", task("after")) }
        }
        model.act(AccountsAct.ShowVersions)
        until(model) { !it.versions.isNullOrEmpty() }
        model.act(AccountsAct.Restore(model.state.value.versions!!.first().id()))
        until(model) { it.versions == null && it.message == Message(R.string.accounts_versions_done) }
        runBlocking {
            val reg = profiles!!.workspace("home").regs.tableNow("tk").getValue("tk/1")
            assertEquals(JsonPrimitive("before"), (reg.value as JsonObject)["text"])
        }
    }

    @Test
    fun twoTapsOnConnectAskGoogleOnce() {
        val tokens = FakeTokens()
        val model = model(tokens)
        model.act(AccountsAct.Connect)
        model.act(AccountsAct.Connect)
        until(model) { it.email == EMAIL && !it.connecting && it.sync.lastAt != null && !it.sync.syncing }
        assertEquals(1, tokens.signIns)

        model.act(AccountsAct.Disconnect)
        model.act(AccountsAct.Disconnect)
        until(model) { it.email == null && !it.connecting }
        assertNull(model.state.value.message)
        runBlocking { assertEquals(1, profiles!!.list().size) }
    }

    private fun Point.id() = at

    private fun both(name: String, shown: AccountsState) {
        show(shown)
        picture("$name-light")
        dark = true
        picture("$name-dark")
    }

    @Test
    fun pictureFull() = both("full", signedIn())

    @Test
    fun pictureEmpty() = both("empty", SIGNED_OUT)

    @Test
    fun pictureOffline() {
        show(signedIn(SyncState(on = true, lastAt = NOW - 3 * 3_600_000, problem = Problem.Offline)))
        picture("offline-light")
    }

    @Test
    fun pictureFailedSignIn() {
        show(SIGNED_OUT.copy(message = Message(R.string.accounts_error_other, 10)))
        compose.onNodeWithText("Could not connect. Try again. (Google code 10)").assertExists()
        picture("error-light")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi", fontScale = 2f)
    fun pictureLargeFont() {
        show(signedIn())
        picture("full-font2-light")
    }

    @Test
    @Config(qualifiers = "w700dp-h891dp-xhdpi")
    fun pictureWide() {
        show(signedIn())
        picture("full-700-light")
    }

    @Test
    fun pictureVersions() {
        show(signedIn().copy(versions = listOf(Point(NOW, "daily"), Point(NOW - 86_400_000, "join"))))
        compose.onNode(isDialog()).assertExists()
        captureScreenRoboImage(
            "src/test/pictures/accounts-versions-light.png",
            RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
        )
    }
}
