package me.undistracted.widgets.core

import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.Profile
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.Workspace

/** What [WidgetSettingsPage] reads and writes. [WidgetPusher] is the one of the app. Calls are safe on the main thread. */
interface SettingsSource {
    /** The profile in use, which a widget that is not placed shows. */
    suspend fun profile(): String

    suspend fun profiles(): List<Profile>

    /** `null` when the profile is gone from this phone. */
    suspend fun workspace(profileId: String): Workspace?

    suspend fun binding(appWidgetId: Int): BindingRow?

    suspend fun bindings(): List<BindingRow>

    /** Binds or binds again and draws the widget. */
    suspend fun bind(row: BindingRow)

    fun now(): Long

    fun zone(): ZoneId

    /** The widget style a widget of [ws] is drawn in. */
    suspend fun style(ws: Workspace): String =
        ws.settings.app("cardStyle") { (it as? JsonPrimitive)?.content.orEmpty() }.first()

    /** A setting was written: draw what it changes now. */
    suspend fun changed() {}
}
