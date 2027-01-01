package me.undistracted.app

import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.toArgb
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import me.undistracted.design.Look
import me.undistracted.design.UmColors
import me.undistracted.design.UmTheme

private const val OPEN = "me.undistracted.app.OPEN"

class MainActivity : ComponentActivity() {
    private var look by mutableStateOf<Look?>(null)
    private var dark by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        applyLook()
        // A widget asks for a screen. This activity is open to other apps, so what comes with
        // it is not trusted: only the ids of things that are there count.
        val asked = intent.takeIf { it.action == OPEN }
        val opened = asked?.getStringExtra("feature")
        val profile = asked?.getStringExtra("profile")
        val instance = asked?.getStringExtra("instance")
        setContent {
            UmTheme(look!!, dark) { AppNav(graph.features, opened = opened, profile = profile, instance = instance) { graph.workspace } }
        }
    }

    // "auto" follows the sun, so it is asked again each time the app comes back.
    override fun onStart() {
        super.onStart()
        applyLook()
        graph.shown()
    }

    override fun onStop() {
        super.onStop()
        graph.hidden()
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        graph.touched()
    }

    private fun applyLook() {
        val next = graph.look.read()
        val night = next.isDark(graph.now())
        if (next == look && night == dark) return
        look = next
        dark = night

        window.setBackgroundDrawable(ColorDrawable(UmColors.of(next, night).pageBg.toArgb()))
        val bars = if (night) {
            SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        enableEdgeToEdge(bars, bars)
        // The next start has the right ground before any code of ours runs.
        if (Build.VERSION.SDK_INT >= 31) {
            splashScreen.setSplashScreenTheme(if (night) R.style.Theme_Um_Splash_Dark else R.style.Theme_Um_Splash)
        }
    }
}
