package me.undistracted.data.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities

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
}
