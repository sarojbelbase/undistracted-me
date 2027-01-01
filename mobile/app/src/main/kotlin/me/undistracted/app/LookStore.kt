package me.undistracted.app

import android.content.Context
import android.os.StrictMode
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import me.undistracted.design.Look
import me.undistracted.model.look.computeAutoMode

private const val SETTINGS = "settings"

/** Dark or light now: "auto" follows the sun. */
internal fun Look.isDark(now: Long): Boolean =
    if (mode == "auto") computeAutoMode(now, ZoneId.systemDefault()) == "dark" else mode == "dark"

/**
 * A copy of the look settings of the profile in use, so the first frame has the
 * right colors. It is the one thing read from disk before that frame. Opening it
 * may make the folder, so writes are allowed too.
 */
class LookStore(private val context: Context) {
    fun read(): Look {
        val before = StrictMode.allowThreadDiskWrites()
        return try {
            val text = prefs().getString(SETTINGS, null)
            Look.of(text?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() })
        } finally {
            StrictMode.setThreadPolicy(before)
        }
    }

    /** [settings] as stored: `widgetStyle`, `mode`, `accent` and the rest. */
    fun save(settings: JsonObject) = prefs().edit().putString(SETTINGS, settings.toString()).apply()

    private fun prefs() = context.getSharedPreferences("look", Context.MODE_PRIVATE)
}
