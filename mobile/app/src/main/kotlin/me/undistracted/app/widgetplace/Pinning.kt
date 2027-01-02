package me.undistracted.app.widgetplace

import android.content.Context
import android.content.Intent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import me.undistracted.app.R
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.umDuration
import me.undistracted.widgets.core.Placed

/** The system says nothing when the person says no, so "Adding" ends by itself. */
private const val ADDING_MS = 10_000L
private const val NOTICE_MS = 4_000L

/** Where asking the launcher for a widget stands, on one screen. */
@Stable
internal class Pinning(
    /** The type that reads "Adding". */
    val adding: String?,
    /** The type to add by hand, as the launcher cannot be asked. */
    val manual: String?,
    /** What was just placed. */
    val done: Placed?,
    val add: (String) -> Unit,
    val closeManual: () -> Unit,
    val closeNotice: () -> Unit,
)

@Composable
internal fun rememberPinning(data: PlaceData): Pinning {
    var adding by rememberSaveable { mutableStateOf<String?>(null) }
    // Longer than "Adding": the answer may come after the screen is back.
    var waiting by rememberSaveable { mutableStateOf<String?>(null) }
    var manual by rememberSaveable { mutableStateOf<String?>(null) }
    var done by remember { mutableStateOf<Placed?>(null) }
    val scope = rememberCoroutineScope()
    val pinned by data.pinned.collectAsStateWithLifecycle()

    LaunchedEffect(pinned, waiting) {
        val placed = pinned ?: return@LaunchedEffect
        if (placed.type != waiting) return@LaunchedEffect
        done = placed
        waiting = null
        adding = null
        data.seen()
    }
    LaunchedEffect(adding) {
        if (adding == null) return@LaunchedEffect
        delay(ADDING_MS)
        adding = null
    }
    LaunchedEffect(done) {
        if (done == null) return@LaunchedEffect
        delay(NOTICE_MS)
        done = null
    }
    LifecycleResumeEffect(data) {
        data.refresh()
        adding = null
        onPauseOrDispose {}
    }

    return Pinning(
        adding, manual, done,
        add = { type ->
            if (!data.canPin()) {
                manual = type
            } else if (adding == null) {
                adding = type
                waiting = type
                done = null
                scope.launch {
                    if (!data.pin(type)) {
                        adding = null
                        waiting = null
                        manual = type
                    }
                }
            }
        },
        closeManual = { manual = null },
        closeNotice = { done = null },
    )
}

/** To the home screen, where the new widget is. */
private fun goHome(context: Context) {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { context.startActivity(home) }
}

/** The three steps for a launcher that cannot be asked, and the notice after a widget was placed. */
@Composable
internal fun BoxScope.PinningMessages(pinning: Pinning, openSettings: (Placed) -> Unit) {
    pinning.manual?.let { type -> ByHand(type, pinning.closeManual) }
    // Kept while it fades out.
    var last by remember { mutableStateOf(pinning.done) }
    if (pinning.done != null) last = pinning.done
    val fade = umDuration(220)
    AnimatedVisibility(
        pinning.done != null,
        Modifier.align(Alignment.BottomCenter),
        enter = fadeIn(tween(fade)),
        exit = fadeOut(tween(fade)),
    ) {
        val placed = last ?: return@AnimatedVisibility
        val name = entryOf(placed.type)?.let { stringResource(it.title) } ?: return@AnimatedVisibility
        val shape = RoundedCornerShape(8.dp)
        // The notice is see-through, so it gets a ground of its own over the list.
        Box(Modifier.padding(16.dp).fillMaxWidth().background(UmTheme.colors.modalBg.copy(alpha = 1f), shape)) {
            UmNotice(stringResource(R.string.widgetplace_done, name)) {
                val context = LocalContext.current
                UmButton(
                    stringResource(R.string.widgetplace_settings_action),
                    {
                        pinning.closeNotice()
                        openSettings(placed)
                    },
                    kind = UmButtonKind.Soft,
                    size = UmButtonSize.Sm,
                )
                UmButton(
                    stringResource(R.string.widgetplace_go_see),
                    {
                        pinning.closeNotice()
                        goHome(context)
                    },
                    kind = UmButtonKind.Soft,
                    size = UmButtonSize.Sm,
                )
            }
        }
    }
}

@Composable
private fun ByHand(type: String, close: () -> Unit) {
    val title = stringResource(R.string.widgetplace_by_hand)
    val name = entryOf(type)?.let { stringResource(it.title) } ?: return
    val steps = listOf(
        stringResource(R.string.widgetplace_by_hand_1),
        stringResource(R.string.widgetplace_by_hand_2),
        stringResource(R.string.widgetplace_by_hand_3, name),
    )
    val gotIt = stringResource(R.string.widgetplace_got_it)
    UmStepDialog(
        title,
        listOf(
            UmStep(title) {
                steps.forEach { Text(it, style = UmTheme.type.body) }
                Box(Modifier.fillMaxWidth(), Alignment.Center) { UmButton(gotIt, close, kind = UmButtonKind.Primary) }
            },
        ),
        close,
    )
}
