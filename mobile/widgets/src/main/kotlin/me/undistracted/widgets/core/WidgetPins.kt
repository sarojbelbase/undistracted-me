package me.undistracted.widgets.core

import android.content.Context
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf

/** A widget that is on the home screen. */
data class Placed(val appWidgetId: Int, val type: String, val profileId: String, val instanceId: String)

/** What is on the home screen and how a widget gets there. */
object WidgetPins {
    fun placed(context: Context): Flow<List<Placed>> = flowOf(emptyList())

    /** False when the launcher cannot be asked to place a widget. */
    fun canPin(context: Context): Boolean = false

    /** Asks the launcher. False when it was not asked. */
    suspend fun pin(context: Context, type: String): Boolean = false
}
