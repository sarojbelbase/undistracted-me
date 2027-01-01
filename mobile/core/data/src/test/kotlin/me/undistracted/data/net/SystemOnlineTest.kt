package me.undistracted.data.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowNetworkCapabilities

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class SystemOnlineTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val manager = context.getSystemService(ConnectivityManager::class.java)

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test
    fun saysWhenTheInternetIsBack() = runTest {
        var backs = 0
        val watching = launch(UnconfinedTestDispatcher(testScheduler)) { SystemOnline(context).back().collect { backs++ } }
        val callback = shadowOf(manager).networkCallbacks.single()
        val network = manager.activeNetwork!!
        callback.onAvailable(network)
        callback.onLost(network)
        val before = backs
        callback.onAvailable(network)
        assertEquals(before + 1, backs)
        callback.onAvailable(network) // from one network to another
        assertEquals(before + 1, backs)
        watching.cancel()
        runCurrent()
        assertTrue(shadowOf(manager).networkCallbacks.isEmpty())
    }

    @Test
    fun followsTheSystem() {
        val capabilities = ShadowNetworkCapabilities.newInstance()
        shadowOf(capabilities).addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, capabilities)
        assertTrue(SystemOnline(context).isOnline())

        shadowOf(manager).setDefaultNetworkActive(false)
        shadowOf(manager).setActiveNetworkInfo(null)
        assertFalse(SystemOnline(context).isOnline())
    }
}
