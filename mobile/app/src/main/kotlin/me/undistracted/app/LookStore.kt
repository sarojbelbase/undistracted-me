package me.undistracted.app

import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.os.StrictMode
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.Look
import me.undistracted.model.look.computeAutoMode

private const val SETTINGS = "settings"
private const val OWN = "own"
private const val START = "start"

/** A mode only this phone has, for its own look: dark when the phone is dark. */
internal const val PHONE_MODE = "phone"

private fun systemDark(): Boolean =
    Resources.getSystem().configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

/** Dark or light now: "auto" follows the sun, "phone" the phone. */
internal fun Look.isDark(now: Long): Boolean = when (mode) {
    "auto" -> computeAutoMode(now, ZoneId.systemDefault()) == "dark"
    PHONE_MODE -> systemDark()
    else -> mode == "dark"
}

/**
 * What is read from disk before the first frame, so that it has the right colors
 * and shows the right place: a copy of the look settings of the profile in use,
 * the look of this phone only when it has one, and the place the app opens on.
 * Opening it may make the folder, so writes are allowed too.
 */
class LookStore(private val context: Context) {
    /** The look in use: the own one of this phone, else the synced one. */
    fun read(): Look = own() ?: stored(SETTINGS) ?: Look.of(null)

    /** `null` while this phone uses the synced look. */
    fun own(): Look? = stored(OWN)

    /** [settings] as stored: `cardStyle`, `mode`, `accent` and the rest. */
    fun save(settings: JsonObject) = prefs().edit().putString(SETTINGS, settings.toString()).apply()

    /** `null` goes back to the synced look. */
    fun saveOwn(look: Look?) = prefs().edit().putString(OWN, look?.let { json(it).toString() }).apply()

    /** The name of the [me.undistracted.app.Tab] the app opens on, `null` for the first. */
    fun start(): String? = reading { prefs().getString(START, null) }

    fun saveStart(tab: String) = prefs().edit().putString(START, tab).apply()

    private fun stored(key: String): Look? = reading {
        prefs().getString(key, null)
            ?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
            ?.let { Look.of(it) }
    }

    private fun <T> reading(block: () -> T): T {
        val before = StrictMode.allowThreadDiskWrites()
        return try {
            block()
        } finally {
            StrictMode.setThreadPolicy(before)
        }
    }

    private fun prefs() = context.getSharedPreferences("look", Context.MODE_PRIVATE)

    companion object {
        fun json(look: Look) = JsonObject(
            mapOf(
                "cardStyle" to JsonPrimitive(look.cardStyle),
                "mode" to JsonPrimitive(look.mode),
                "accent" to JsonPrimitive(look.accent),
                "palette" to JsonPrimitive(look.palette),
            ),
        )
    }
}
