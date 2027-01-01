package me.undistracted.design.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import me.undistracted.design.R
import me.undistracted.design.UmTheme

/** Why what is shown may not be the newest. The app maps `me.undistracted.data.Problem` to it. */
enum class UmProblem { Offline, SignedOut, NoScope, Full, Newer, Failed }

/** What there is to show: the app maps `Loadable<T>` to it. */
data class UmLoad<T>(val value: T?, val at: Long? = null, val problem: UmProblem? = null)

/** "just now", "5m ago", "2h ago", "3d ago", as in the extension. */
@Composable
fun umAge(at: Long, now: Long): String {
    val minutes = ((now - at) / 60_000).coerceAtLeast(0).toInt()
    return when {
        minutes < 1 -> stringResource(R.string.ui_age_now)
        minutes < 60 -> stringResource(R.string.ui_age_minutes, minutes)
        minutes < 24 * 60 -> stringResource(R.string.ui_age_hours, minutes / 60)
        else -> stringResource(R.string.ui_age_days, minutes / (24 * 60))
    }
}

/**
 * Every state of spec section 12, with the same words everywhere.
 *
 * [loadable] null, or no value and no problem: still loading. A value that
 * [isEmpty] is the first run and shows [empty]. Saved data stays on screen with
 * what went wrong under it.
 */
@Composable
fun <T> UmLoadable(
    loadable: UmLoad<T>?,
    empty: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    isEmpty: (T) -> Boolean = { (it as? Collection<*>)?.isEmpty() == true },
    onRetry: (() -> Unit)? = null,
    onSignIn: (() -> Unit)? = null,
    now: Long = System.currentTimeMillis(),
    content: @Composable (T) -> Unit,
) {
    val value = loadable?.value
    val problem = loadable?.problem
    val retry: (@Composable () -> Unit)? = onRetry?.let {
        { UmButton(stringResource(R.string.ui_try_again), it, kind = UmButtonKind.Soft, size = UmButtonSize.Sm) }
    }
    val signIn: (@Composable () -> Unit)? = onSignIn?.let {
        { UmButton(stringResource(R.string.ui_sign_in), it, kind = UmButtonKind.Soft, size = UmButtonSize.Sm) }
    }
    Box(modifier.fillMaxWidth()) {
        if (value == null) {
            when (problem) {
                null -> Placeholder()
                UmProblem.Offline -> UmEmpty(
                    stringResource(R.string.ui_offline_title),
                    text = stringResource(R.string.ui_offline_text),
                    action = retry,
                )
                UmProblem.SignedOut -> UmEmpty(stringResource(R.string.ui_signed_out), action = signIn)
                UmProblem.NoScope -> UmEmpty(stringResource(R.string.ui_no_access), action = signIn)
                UmProblem.Full -> UmEmpty(stringResource(R.string.ui_full))
                UmProblem.Newer -> UmEmpty(stringResource(R.string.ui_newer))
                UmProblem.Failed -> UmEmpty(
                    stringResource(R.string.ui_failed_title),
                    text = stringResource(R.string.ui_failed_text),
                    action = retry,
                )
            }
        } else {
            Column {
                if (isEmpty(value)) empty() else content(value)
                val age = loadable.at?.let { umAge(it, now) }
                when (problem) {
                    null -> Unit
                    UmProblem.Offline -> if (age != null) OfflineMark(age)
                    UmProblem.Failed -> Row(
                        Modifier.fillMaxWidth(),
                        Arrangement.spacedBy(8.dp, Alignment.End),
                        Alignment.CenterVertically,
                    ) {
                        if (age != null) UmText(age, UmTheme.type.rowMeta)
                        retry?.invoke()
                    }
                    UmProblem.SignedOut -> UmNotice(stringResource(R.string.ui_signed_out), tone = UmTone.Warn, actions = signIn)
                    UmProblem.NoScope -> UmNotice(stringResource(R.string.ui_no_access), tone = UmTone.Warn, actions = signIn)
                    UmProblem.Full -> UmNotice(stringResource(R.string.ui_full), tone = UmTone.Warn)
                    UmProblem.Newer -> UmNotice(stringResource(R.string.ui_newer), tone = UmTone.Warn)
                }
            }
        }
    }
}

/** The small mark of saved data shown without internet: its age. */
@Composable
private fun OfflineMark(age: String) {
    val said = stringResource(R.string.ui_offline_mark, age)
    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp), Alignment.CenterEnd) {
        UmText(age, UmTheme.type.rowMeta, Modifier.semantics { contentDescription = said })
    }
}

/** Quiet bars where the rows will be. No shimmer. */
@Composable
private fun Placeholder() {
    val said = stringResource(R.string.ui_loading)
    val bar = UmTheme.colors.ink1.copy(alpha = 0.07f)
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp).semantics { contentDescription = said },
        Arrangement.spacedBy(20.dp),
    ) {
        listOf(1f, 0.8f, 0.9f).forEach {
            Box(Modifier.fillMaxWidth(it).height(12.dp).background(bar, RoundedCornerShape(6.dp)))
        }
    }
}
