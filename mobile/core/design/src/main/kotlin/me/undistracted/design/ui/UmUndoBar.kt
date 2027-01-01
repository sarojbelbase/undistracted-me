package me.undistracted.design.ui

import android.view.accessibility.AccessibilityManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import me.undistracted.design.R
import me.undistracted.design.UmTheme

private const val UNDO_MS = 6_000L
private const val UNDO_TALKBACK_MS = 20_000L

/**
 * The twin of Snackbar.jsx with its Undo. It stays 6 s, longer when TalkBack
 * runs, then calls [onGone] once. [id] tells one message from the next.
 */
@Composable
fun UmUndoBar(
    message: String,
    onUndo: () -> Unit,
    onGone: () -> Unit,
    modifier: Modifier = Modifier,
    id: Any = message,
) {
    val colors = UmTheme.colors
    val context = LocalContext.current
    val access = LocalAccessibilityManager.current
    var shown by remember(id) { mutableStateOf(true) }
    val gone by rememberUpdatedState(onGone)
    LaunchedEffect(id) {
        val talkBack = context.getSystemService(AccessibilityManager::class.java)?.isTouchExplorationEnabled == true
        val base = if (talkBack) UNDO_TALKBACK_MS else UNDO_MS
        val asked = access?.calculateRecommendedTimeoutMillis(base, containsText = true, containsControls = true) ?: base
        delay(maxOf(base, asked))
        shown = false
        gone()
    }
    if (!shown) return
    val shape = RoundedCornerShape(12.dp)
    val retroNight = UmTheme.dark && UmTheme.look.cardStyle == "retro"
    Row(
        modifier
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .widthIn(max = 480.dp)
            .dropShadow(shape, Shadow(24.dp, Color.Black.copy(alpha = 0.14f), offset = DpOffset(0.dp, 6.dp)))
            // Retro has no border and its shadow does not show by night, so the fill is a step up.
            .background(if (retroNight) colors.surface3 else colors.modalBg.copy(alpha = 1f), shape)
            .border(1.dp, edgeColor(colors.cardBorder), shape)
            .heightIn(min = TOUCH)
            .padding(start = 16.dp, end = 4.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        UmText(message, UmTheme.type.body.copy(fontSize = 13.sp), Modifier.weight(1f, fill = false).padding(vertical = 10.dp))
        Box(
            Modifier
                .umPress({
                    shown = false
                    onUndo()
                })
                .padding(horizontal = 12.dp),
            Alignment.Center,
        ) {
            UmText(stringResource(R.string.ui_undo), UmTheme.type.body.copy(color = colors.accent, fontWeight = FontWeight.SemiBold, fontSize = 13.sp))
        }
    }
}
