package me.undistracted.design.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay

/** How long a tap is believed before the stored value is shown again. */
private const val BELIEVED_MS = 3_000L

private class Tapped<T>(val to: T)

/**
 * What a control shows and how a tap moves it. The tap shows at once, and [value], which
 * may come back through the database, takes over when it arrives. A change that never
 * arrives was refused, so the control goes back.
 */
@Composable
fun <T> rememberMoved(value: T): Pair<T, (T) -> Unit> {
    var tapped by remember { mutableStateOf<Tapped<T>?>(null) }
    // Only when the value changes: after two quick taps the old one is still there.
    LaunchedEffect(value) { if (tapped?.to == value) tapped = null }
    LaunchedEffect(tapped) {
        if (tapped != null) {
            delay(BELIEVED_MS)
            tapped = null
        }
    }
    val held = tapped
    return (if (held != null) held.to else value) to { next -> tapped = Tapped(next) }
}
