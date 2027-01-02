package me.undistracted.app

import android.content.Intent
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import me.undistracted.design.Look
import me.undistracted.design.UmColors
import me.undistracted.design.UmTheme

private const val OPEN = "me.undistracted.app.OPEN"

/** See-through system bars with icons that can be read on a [dark] or a light page. */
internal fun ComponentActivity.systemBars(dark: Boolean) {
    val bars = if (dark) {
        SystemBarStyle.dark(Color.TRANSPARENT)
    } else {
        SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
    }
    enableEdgeToEdge(bars, bars)
}

class MainActivity : ComponentActivity() {
    private var look by mutableStateOf<Look?>(null)
    private var dark by mutableStateOf(false)
    private var asked by mutableStateOf<Asked?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        applyLook()
        val start = Tab.entries.firstOrNull { it.name == graph.look.start() } ?: Tab.Today
        val first = askedBy(intent)
        setContent {
            UmTheme(look!!, dark) {
                AppNav(graph.features, start, first?.feature, first?.profile, first?.instance, asked) { graph.workspace }
            }
        }
        // A changed look shows at once, and "auto" changes with the sun while the app is open.
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                graph.lookSource.look.collectLatest { followSun(it, graph.now, ::applyLook) }
            }
        }
    }

    // A widget tapped while the app is there: it moves on from where it is.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val next = askedBy(intent) ?: return
        setIntent(intent)
        asked = next
    }

    // A widget asks for a screen. This activity is open to other apps, so what comes with
    // it is not trusted: only the ids of things that are there count.
    private fun askedBy(intent: Intent): Asked? = intent.takeIf { it.action == OPEN }?.let {
        Asked(it.getStringExtra("feature"), it.getStringExtra("profile"), it.getStringExtra("instance"))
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

    private fun applyLook(next: Look = graph.lookSource.look.value) {
        val night = next.isDark(graph.now())
        if (next == look && night == dark) return
        look = next
        dark = night

        window.setBackgroundDrawable(ColorDrawable(UmColors.of(next, night).pageBg.toArgb()))
        systemBars(night)
        // The next start has the right ground before any code of ours runs.
        if (Build.VERSION.SDK_INT >= 31) {
            splashScreen.setSplashScreenTheme(if (night) R.style.Theme_Um_Splash_Dark else R.style.Theme_Um_Splash)
        }
    }
}
