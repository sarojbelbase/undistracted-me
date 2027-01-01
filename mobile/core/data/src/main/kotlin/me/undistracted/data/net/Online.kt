package me.undistracted.data.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow

/** Is there internet, as far as the system knows. */
fun interface Online {
    fun isOnline(): Boolean
}

/** Needs the ACCESS_NETWORK_STATE permission. */
class SystemOnline(context: Context) : Online {
    private val manager = context.getSystemService(ConnectivityManager::class.java)

    override fun isOnline(): Boolean =
        manager.getNetworkCapabilities(manager.activeNetwork)
            ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true

    /** Says when there is a network again after there was none. Listens only while collected. */
    fun back(): Flow<Unit> = callbackFlow {
        var away = !isOnline()
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                if (away) trySend(Unit)
                away = false
            }

            override fun onLost(network: Network) {
                away = true
            }
        }
        manager.registerDefaultNetworkCallback(callback)
        awaitClose { manager.unregisterNetworkCallback(callback) }
    }
}
