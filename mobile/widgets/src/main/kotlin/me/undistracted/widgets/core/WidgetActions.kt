package me.undistracted.widgets.core

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import androidx.glance.GlanceId
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import me.undistracted.data.store.Workspace

/** A tap that changes records. The widget is drawn again before it returns. */
abstract class UmAction : ActionCallback {
    abstract suspend fun act(context: Context, ws: Workspace, key: WidgetKey, parameters: ActionParameters)

    final override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) =
        perform(context, GlanceAppWidgetManager(context).getAppWidgetId(glanceId), parameters)

    internal suspend fun perform(context: Context, appWidgetId: Int, parameters: ActionParameters) {
        val pusher = WidgetPusher.of(context) ?: return
        val key = pusher.binding(appWidgetId)?.key() ?: return
        val ws = pusher.workspace(key.profileId) ?: return
        // A tap on an old face must not write into a removed list.
        if (Bindings.present(ws, key.type, key.instanceId)) act(context, ws, key, parameters)
        pusher.flush(first = appWidgetId)
    }
}

object WidgetActions {
    private const val DIALOG = "me.undistracted.app.DIALOG"
    internal const val OPEN = "me.undistracted.app.OPEN"

    /** Run [A] with [params]. */
    inline fun <reified A : UmAction> run(vararg params: ActionParameters.Pair<out Any>): Action =
        actionRunCallback<A>(actionParametersOf(*params))

    /** The add or edit dialog of [feature] over the home screen. */
    fun dialog(context: Context, feature: String, key: WidgetKey, item: String? = null): Action =
        actionStartActivity(intent(context, DIALOG, feature, key, item))

    /** The screen of [feature] in the app. */
    fun open(context: Context, feature: String, key: WidgetKey, item: String? = null): Action =
        actionStartActivity(intent(context, OPEN, feature, key, item))

    /** The setup screen of one placed widget. */
    fun configure(context: Context, appWidgetId: Int): Action = actionStartActivity(configureIntent(context, appWidgetId))

    internal fun configureIntent(context: Context, appWidgetId: Int): Intent =
        Intent(context, ConfigActivity::class.java)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)

    internal fun intent(context: Context, action: String, feature: String, key: WidgetKey, item: String?): Intent =
        Intent(action)
            .setPackage(context.packageName)
            // What is open stays, with what was typed into it: the activity takes the new intent.
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("feature", feature)
            .putExtra("profile", key.profileId)
            .putExtra("instance", key.instanceId)
            .apply { if (item != null) putExtra("item", item) }
}
