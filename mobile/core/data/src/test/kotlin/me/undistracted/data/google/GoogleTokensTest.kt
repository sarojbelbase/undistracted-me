package me.undistracted.data.google

import android.app.Application
import android.app.PendingIntent
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import me.undistracted.data.net.FakeClock
import me.undistracted.sync.SyncError
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val MINUTE = 60_000L

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class GoogleTokensTest {
    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val clock = FakeClock()
    private var account: String? = "test@example.com"

    private inner class FakePlay : PlayAuth {
        val asked = mutableListOf<AuthRequest>()
        val cleared = mutableListOf<String>()
        var next: AuthResult? = null
        var screen: AuthResult = AuthResult.Refused

        override suspend fun authorize(request: AuthRequest): AuthResult {
            asked += request
            delay(10)
            return next ?: AuthResult.Token("t${asked.size}", GoogleScopes.SIGN_IN.toSet(), clock.now() + 60 * MINUTE)
        }

        override fun fromScreen(data: Intent?) = screen

        override suspend fun clearToken(token: String) {
            cleared += token
        }
    }

    private val play = FakePlay()
    private val tokens = PlayGoogleTokens(play, { account }, clock)

    private fun aScreen() = PendingIntent.getActivity(app, 0, Intent(), PendingIntent.FLAG_IMMUTABLE)

    private suspend fun ok(renew: Boolean = false) = (tokens.token("p", renew) as TokenState.Ok).token

    private suspend fun code(block: suspend () -> Unit): String? = try {
        block()
        null
    } catch (e: SyncError) {
        e.code
    }

    @Test
    fun signInAsksTheSixScopesOfTheExtension() {
        val base = "https://www.googleapis.com/auth/"
        assertEquals(
            listOf("calendar.readonly", "contacts.readonly", "tasks", "userinfo.profile", "userinfo.email", "drive.appdata")
                .map { base + it },
            GoogleScopes.SIGN_IN,
        )
        assertEquals(base + "gmail.labels", GoogleScopes.GMAIL_LABELS)
    }

    @Test
    fun theFirstSignInShowsTheAccountList() = runTest {
        tokens.signIn()
        assertEquals(listOf(AuthRequest(null, GoogleScopes.SIGN_IN, chooseAccount = true)), play.asked)
    }

    @Test
    fun laterAsksNameTheAccount() = runTest {
        assertEquals("t1", ok())
        assertEquals(listOf(AuthRequest("test@example.com", GoogleScopes.SIGN_IN)), play.asked)
    }

    @Test
    fun aProfileWithoutAnAccountAsksNothing() = runTest {
        account = null
        assertEquals(TokenState.SignedOut, tokens.token("p"))
        assertTrue(play.asked.isEmpty())
    }

    @Test
    fun theTokenIsKeptUntilTwoMinutesBeforeItsEnd() = runTest {
        assertEquals("t1", ok())
        clock.pass(58 * MINUTE - 1)
        assertEquals("t1", ok())
        clock.pass(1)
        assertEquals("t2", ok())
    }

    @Test
    fun anotherAccountDoesNotGetTheKeptToken() = runTest {
        assertEquals("t1", ok())
        account = "other@example.com"
        assertEquals("t2", ok())
    }

    @Test
    fun aScreenInTheBackgroundIsHandedBackAndNotStarted() = runTest {
        val screen = aScreen()
        play.next = AuthResult.Screen(screen)
        assertSame(screen, (tokens.token("p") as TokenState.NeedsScreen).intent)
        assertNull(shadowOf(app).nextStartedActivity)
    }

    @Test
    fun afterA401ThereIsOneClearAndOneNewAsk() = runTest {
        ok()
        assertEquals("t2", ok(renew = true))
        assertEquals(listOf("t1"), play.cleared)
        assertEquals(2, play.asked.size)
    }

    @Test
    fun twoCallsAtOnceAskOnce() = runTest {
        assertEquals(listOf("t1", "t1"), listOf(async { ok() }, async { ok() }).awaitAll())
        assertEquals(1, play.asked.size)
    }

    @Test
    fun two401sAtOnceClearOnce() = runTest {
        ok()
        assertEquals(listOf("t2", "t2"), listOf(async { ok(true) }, async { ok(true) }).awaitAll())
        assertEquals(listOf("t1"), play.cleared)
        assertEquals(2, play.asked.size)
    }

    @Test
    fun aMissingScopeDisablesOnlyItsFeature() = runTest {
        val scopes = GoogleScopes.SIGN_IN.toSet() - GoogleFeature.Tasks.scope
        play.next = AuthResult.Token("t", scopes, clock.now() + 60 * MINUTE)
        val state = tokens.token("p") as TokenState.Ok
        assertEquals(
            listOf(GoogleFeature.Tasks, GoogleFeature.Mail),
            GoogleFeature.entries.filterNot { state.allows(it) },
        )
        assertEquals("t", tokens.driveToken("p").token(false))
    }

    @Test
    fun driveHearsWhyThereIsNoToken() = runTest {
        val drive = tokens.driveToken("p")
        play.next = AuthResult.Screen(aScreen())
        assertNull(drive.token(false))
        play.next = AuthResult.Offline
        assertEquals("offline", code { drive.token(false) })
        play.next = AuthResult.Token("t", setOf(GoogleFeature.Calendar.scope), clock.now() + 60 * MINUTE)
        assertEquals("no_access", code { drive.token(false) })
    }

    @Test
    fun driveRenewsOnA401() = runTest {
        val drive = tokens.driveToken("p")
        assertEquals("t1", drive.token(false))
        assertEquals("t2", drive.token(true))
        assertEquals(listOf("t1"), play.cleared)
    }

    @Test
    fun gmailIsOnlyAskedByName() = runTest {
        ok()
        val screen = aScreen()
        play.next = AuthResult.Screen(screen)
        assertSame(screen, (tokens.ask("p", GoogleScopes.GMAIL_LABELS) as TokenState.NeedsScreen).intent)
        assertEquals(listOf(GoogleScopes.GMAIL_LABELS), play.asked.last().scopes)
        assertEquals("test@example.com", play.asked.last().account)
    }

    @Test
    fun theAnswerForOneScopeIsNotKept() = runTest {
        ok()
        play.next = AuthResult.Token("mail", setOf(GoogleScopes.GMAIL_LABELS), clock.now() + 60 * MINUTE)
        tokens.ask("p", GoogleScopes.GMAIL_LABELS)
        play.next = null
        assertEquals("t3", tokens.driveToken("p").token(false))
        assertEquals(GoogleScopes.SIGN_IN, play.asked.last().scopes)
    }

    @Test
    fun theAnswerOfAScreenDropsWhatWasKept() = runTest {
        ok()
        play.screen = AuthResult.Token("new", GoogleScopes.SIGN_IN.toSet(), clock.now() + 60 * MINUTE)
        assertEquals("new", (tokens.fromScreen(Intent()) as TokenState.Ok).token)
        assertEquals("t2", ok())
    }

    @Test
    fun noPlayServicesIsAStateWithWords() = runTest {
        // Robolectric has no Play services: the real adapter, not the fake.
        val real = PlayGoogleTokens(PlayClientAuth(app, clock), { account }, clock)
        val state = real.token("p") as TokenState.Unavailable
        assertTrue(app.getString(state.words).isNotBlank())
        assertNull(real.driveToken("p").token(false))
        GoogleFeature.entries.forEach { assertNotNull(app.getString(it.off)) }
    }

    @Test
    fun noTokenShowsInText() {
        assertFalse(TokenState.Ok("secret").toString().contains("secret"))
        assertFalse(AuthResult.Token("secret", emptySet(), 0).toString().contains("secret"))
    }
}
