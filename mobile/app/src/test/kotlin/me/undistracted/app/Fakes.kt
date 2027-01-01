package me.undistracted.app

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.design.UmTheme
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveFile
import me.undistracted.sync.DriveSaved
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetworkCapabilities

/** Google that says [answer] to a sign-in. */
internal class FakeTokens(var answer: TokenState = TokenState.Ok("t"), var fromScreen: TokenState = answer) : GoogleTokens {
    var signIns = 0

    override suspend fun token(profileId: String, renew: Boolean): TokenState = TokenState.Ok("t")
    override suspend fun signIn(): TokenState = answer.also { signIns++ }
    override suspend fun ask(profileId: String, scope: String): TokenState = answer
    override suspend fun fromScreen(data: Intent?): TokenState = fromScreen
}

/** A Drive in memory that counts what was written. */
internal class MemoryDrive : Drive {
    val files = linkedMapOf<String, Pair<DriveFile, String>>()
    var writes = 0
    private var ids = 0

    fun put(name: String, text: String = "{}", at: Long = 1_798_761_600_000) {
        val id = "f${++ids}"
        files[id] = DriveFile(id, name, "m$ids", at, text.length.toLong()) to text
    }

    override suspend fun list() = files.values.map { it.first }
    override suspend fun read(id: String) = files[id]?.second

    override suspend fun create(name: String, text: String): DriveSaved {
        writes++
        put(name, text)
        return files.values.last().first.let { DriveSaved(it.id, it.md5) }
    }

    override suspend fun update(id: String, text: String): DriveSaved? {
        writes++
        val old = files[id]?.first ?: return null
        val next = old.copy(md5 = "m${++ids}")
        files[id] = next to text
        return DriveSaved(id, next.md5)
    }

    override suspend fun remove(id: String) {
        writes++
        files.remove(id)
    }
}

/** Robolectric starts with a network that has no internet. */
internal fun Context.online() {
    val manager = getSystemService(ConnectivityManager::class.java)
    val capabilities = ShadowNetworkCapabilities.newInstance()
    shadowOf(capabilities).addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, capabilities)
}

/** The ground the shell draws behind every page. */
@Composable
internal fun Page(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(UmTheme.colors.pageBg)) { content() }
}
