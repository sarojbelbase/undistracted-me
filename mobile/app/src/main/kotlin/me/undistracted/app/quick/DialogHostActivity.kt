package me.undistracted.app.quick

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import me.undistracted.app.FeatureEntry
import me.undistracted.app.followSun
import me.undistracted.app.graph
import me.undistracted.app.isDark
import me.undistracted.app.systemBars
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmTheme

private const val KEPT_PROFILE = "profile"

/**
 * A see-through screen that shows the dialog of one feature over whatever is
 * there. Closed to other apps. What it cannot open, it closes without a word.
 */
class DialogHostActivity : ComponentActivity() {
    /** The profile the dialog writes to, once known. It never changes while open. */
    private var profile: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val target = DialogTarget.from(intent)
        val feature = target?.let { t -> features(this).firstOrNull { it.id == t.feature } }
        if (feature == null) {
            finish()
            return
        }
        profile = savedInstanceState?.getString(KEPT_PROFILE)
        val source = graph.lookSource
        systemBars(source.look.value.isDark(graph.now()))
        setContent {
            val look by source.look.collectAsStateWithLifecycle()
            val dark by produceState(look.isDark(graph.now()), look) {
                followSun(look, graph.now) { value = it.isDark(graph.now()) }
            }
            LaunchedEffect(dark) { systemBars(dark) }
            UmTheme(look, dark) {
                val workspace by produceState<Workspace?>(null) {
                    value = open(profile ?: target.profile)
                    if (value == null) finish()
                }
                workspace?.let {
                    CompositionLocalProvider(LocalWidgetInstance provides target.instance) {
                        feature.Dialog(it, target.item, ::finish)
                    }
                }
            }
        }
    }

    /** Null for a profile that is not there: records never go to another one. */
    private suspend fun open(wanted: String?): Workspace? = withContext(Dispatchers.IO) {
        val profiles = graph.profiles
        val id = wanted ?: profiles.current().id
        if (profiles.get(id) == null) return@withContext null
        profile = id
        profiles.workspace(id)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(KEPT_PROFILE, profile)
    }

    // The same target keeps what was typed. Another one starts from nothing, so
    // no field or model of the old one is left.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val next = DialogTarget.from(intent) ?: return
        if (next == DialogTarget.from(this.intent)) return
        startActivity(Intent(intent).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
    }

    internal companion object {
        /** Where dialogs are looked up. A test puts its own here. */
        var features: (Context) -> List<FeatureEntry> = { it.graph.features }
    }
}
