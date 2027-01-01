package me.undistracted.widgets.core

import android.content.Context
import android.widget.RemoteViews
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.DpSize
import me.undistracted.design.Look

/** A face drawn outside the home screen. */
object WidgetPreview {
    /**
     * `null` when the widget is not built. With a [key] the face shows the real data and
     * settings of that instance, else the made up [sample].
     */
    suspend fun views(
        context: Context,
        type: String,
        size: DpSize,
        look: Look,
        sample: String = "full",
        key: WidgetKey? = null,
    ): RemoteViews? = null
}

/** [WidgetPreview.views] at the size [modifier] gives, with touch turned off. */
@Composable
fun WidgetPreviewBox(type: String, look: Look, modifier: Modifier = Modifier, key: WidgetKey? = null) {
}
