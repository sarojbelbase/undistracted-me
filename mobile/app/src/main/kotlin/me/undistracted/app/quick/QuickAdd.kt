package me.undistracted.app.quick

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.staticCompositionLocalOf

/** Adding or editing over the home screen: the intent of widgets and app shortcuts. */
object QuickAdd {
    const val ACTION = "me.undistracted.app.DIALOG"

    /** The id of a `FeatureEntry`. */
    const val FEATURE = "feature"
    const val PROFILE = "profile"
    const val INSTANCE = "instance"
    const val ITEM = "item"

    /** Without [profile] it is the one in use, without [item] it adds. */
    fun dialog(
        context: Context,
        feature: String,
        profile: String? = null,
        instance: String? = null,
        item: String? = null,
    ): Intent = Intent(ACTION)
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        .putExtra(FEATURE, feature)
        .putExtra(PROFILE, profile)
        .putExtra(INSTANCE, instance)
        .putExtra(ITEM, item)
}

/** The list of the widget that opened the dialog. Null: the feature's first one, `id = type`. */
val LocalWidgetInstance = staticCompositionLocalOf<String?> { null }

internal data class DialogTarget(val feature: String, val profile: String?, val instance: String?, val item: String?) {
    companion object {
        fun from(intent: Intent): DialogTarget? {
            fun extra(name: String) = intent.getStringExtra(name)?.ifEmpty { null }
            val feature = extra(QuickAdd.FEATURE) ?: return null
            return DialogTarget(feature, extra(QuickAdd.PROFILE), extra(QuickAdd.INSTANCE), extra(QuickAdd.ITEM))
        }
    }
}
