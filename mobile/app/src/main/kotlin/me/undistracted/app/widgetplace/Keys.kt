package me.undistracted.app.widgetplace

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

/** The page of one widget type. [appWidgetId] picks a placed one. */
@Serializable
data class WidgetPageKey(val type: String, val appWidgetId: Int? = null) : NavKey
