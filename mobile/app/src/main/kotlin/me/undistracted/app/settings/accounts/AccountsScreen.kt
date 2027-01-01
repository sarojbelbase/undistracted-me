package me.undistracted.app.settings.accounts

import android.app.PendingIntent
import android.content.Context
import android.text.format.DateUtils
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.data.Problem
import me.undistracted.data.google.userInfo
import me.undistracted.data.sync.Point
import me.undistracted.data.sync.SyncState
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmLocked
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog
import me.undistracted.design.ui.UmTone
import me.undistracted.design.R as DesignR

private const val SURE_FOR = 3_500L

private suspend fun parts(context: Context): AccountsParts = withContext(Dispatchers.IO) {
    val graph = context.graph
    AccountsParts(
        profiles = graph.profiles,
        signIn = GoogleSignIn(graph.tokens, graph.online) { graph.play.lastCode },
        user = { userInfo(graph.api, it) },
        engine = graph.engine,
        signedIn = graph::syncOnScreen,
        now = graph.now,
    )
}

@Composable
internal fun AccountsRoute(back: () -> Unit) {
    val context = LocalContext.current.applicationContext
    val model = viewModel { AccountsModel { parts(context) } }
    val state by model.state.collectAsStateWithLifecycle()
    GoogleScreen(state.screen, model::act)
    AccountsScreen(state, model::act, back)
}

/** Starts the screen Google asked for and takes its answer back. */
@Composable
private fun GoogleScreen(screen: PendingIntent?, act: (AccountsAct) -> Unit) {
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        act(AccountsAct.ScreenAnswer(it.data))
    }
    LaunchedEffect(screen) {
        if (screen == null) return@LaunchedEffect
        act(AccountsAct.ScreenStarted)
        runCatching { launcher.launch(IntentSenderRequest.Builder(screen).build()) }
            .onFailure { act(AccountsAct.ScreenFailed) }
    }
}

@Composable
internal fun AccountsScreen(state: AccountsState, act: (AccountsAct) -> Unit, back: () -> Unit) {
    SettingsPage(R.string.accounts_title, back) {
        if (state.loading) return@SettingsPage
        Account(state, act)
        Sync(state, act)
    }
    state.versions?.let { Versions(it, state.restoring, act) }
}

/** The frame of a settings page: the way back, its name and what is on it. */
@Composable
internal fun SettingsPage(title: Int, back: () -> Unit, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(20.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), back)
            BasicText(
                stringResource(title),
                Modifier.semantics { heading() },
                UmTheme.type.heading.copy(fontSize = 22.sp),
            )
        }
        content()
    }
}

/** The words of [message], with the number Google gave. */
@Composable
internal fun said(message: Message): String {
    val words = stringResource(message.words)
    return if (message.code == null) words else stringResource(R.string.accounts_error_code, words, message.code)
}

@Composable
private fun Account(state: AccountsState, act: (AccountsAct) -> Unit) {
    val google = stringResource(R.string.accounts_google)
    UmSection(stringResource(R.string.accounts_section)) {
        UmRow(
            google,
            description = listOfNotNull(state.name, state.email).joinToString("\n").ifEmpty { stringResource(R.string.accounts_google_hint) },
            icon = UmIcons.GoogleIcon,
        ) {
            val on = state.email != null
            val words = when {
                state.connecting -> R.string.accounts_connecting
                on -> R.string.accounts_disconnect
                else -> R.string.accounts_connect
            }
            val named = stringResource(if (on) R.string.accounts_disconnect_name else R.string.accounts_connect_name, google)
            UmButton(
                stringResource(words),
                { act(if (on) AccountsAct.Disconnect else AccountsAct.Connect) },
                Modifier.semantics { contentDescription = named },
                kind = if (on) UmButtonKind.Secondary else UmButtonKind.Primary,
                size = UmButtonSize.Sm,
                enabled = !state.connecting,
            )
        }
        state.message?.let {
            UmNotice(said(it), tone = if (it.words == R.string.accounts_versions_done) UmTone.Info else UmTone.Warn)
        }
    }
}

/** How sync is doing, in the words of the extension. */
@Composable
private fun line(sync: SyncState, now: Long): String {
    if (!sync.on) return stringResource(R.string.accounts_sync_off)
    val synced = sync.lastAt?.let { stringResource(R.string.accounts_sync_synced, age(now - it)) }
    return when (sync.problem) {
        null -> synced ?: stringResource(R.string.accounts_sync_syncing)
        Problem.Offline -> stringResource(R.string.accounts_sync_offline)
        Problem.Failed -> stringResource(R.string.accounts_sync_failed)
        Problem.SignedOut -> stringResource(R.string.accounts_sync_signed_out)
        Problem.NoScope -> stringResource(R.string.accounts_sync_no_access)
        Problem.Full -> stringResource(R.string.accounts_sync_full)
        Problem.Newer -> stringResource(R.string.accounts_sync_newer)
        Problem.LegacyOnly -> stringResource(R.string.accounts_sync_legacy)
    }
}

@Composable
private fun age(ms: Long): String {
    val minutes = (ms / 60_000).coerceAtLeast(0).toInt()
    return when {
        minutes < 1 -> stringResource(DesignR.string.ui_age_now)
        minutes < 60 -> stringResource(DesignR.string.ui_age_minutes, minutes)
        minutes < 24 * 60 -> stringResource(DesignR.string.ui_age_hours, minutes / 60)
        else -> stringResource(DesignR.string.ui_age_days, minutes / (24 * 60))
    }
}

@Composable
private fun Sync(state: AccountsState, act: (AccountsAct) -> Unit) {
    val sync = state.sync
    UmSection(stringResource(R.string.accounts_sync)) {
        UmRow(stringResource(R.string.accounts_status), description = line(sync, state.now)) {
            if (sync.on) {
                UmButton(
                    stringResource(R.string.accounts_sync_now),
                    { act(AccountsAct.SyncNow) },
                    size = UmButtonSize.Sm,
                    enabled = !sync.syncing,
                )
            }
        }
        // Only a new sign-in helps with these.
        if (sync.on && (sync.problem == Problem.SignedOut || sync.problem == Problem.NoScope)) {
            UmButton(
                stringResource(DesignR.string.ui_sign_in),
                { act(AccountsAct.Connect) },
                kind = UmButtonKind.Primary,
                enabled = !state.connecting,
            )
        }
        BasicText(
            stringResource(if (sync.on) R.string.accounts_sync_on_fact else R.string.accounts_sync_off_fact),
            style = UmTheme.type.caption,
        )
        if (sync.on) BasicText(stringResource(R.string.accounts_sync_part_fact), style = UmTheme.type.caption)
        UmDivider(seed = "versions")
        val versions = stringResource(R.string.accounts_versions)
        UmRow(versions, description = stringResource(R.string.accounts_versions_hint), icon = UmIcons.ClockHistory) {
            UmLocked(!sync.on, versions, stringResource(R.string.accounts_versions_locked)) {
                UmButton(stringResource(R.string.accounts_versions_see), { act(AccountsAct.ShowVersions) }, size = UmButtonSize.Sm)
            }
        }
    }
}

private val REASONS = mapOf(
    "join" to R.string.accounts_reason_join,
    "daily" to R.string.accounts_reason_daily,
    "restore" to R.string.accounts_reason_restore,
)

@Composable
private fun Versions(points: List<Point>, busy: Boolean, act: (AccountsAct) -> Unit) {
    val context = LocalContext.current
    // Going back takes a second tap, as in the extension.
    var sure by remember { mutableStateOf<Long?>(null) }
    LaunchedEffect(sure) {
        if (sure != null) {
            delay(SURE_FOR)
            sure = null
        }
    }
    val title = stringResource(R.string.accounts_versions)
    val empty = stringResource(R.string.accounts_versions_empty)
    UmStepDialog(
        title = title,
        subtitle = stringResource(R.string.accounts_versions_subtitle),
        icon = UmIcons.ClockHistory,
        busy = busy,
        onClose = { act(AccountsAct.CloseVersions) },
        steps = listOf(
            UmStep(title) {
                if (points.isEmpty()) BasicText(empty, style = UmTheme.type.body.copy(color = UmTheme.colors.ink3))
                Column(Modifier.fillMaxWidth()) {
                    points.forEach { point ->
                        val date = DateUtils.formatDateTime(
                            context,
                            point.at,
                            DateUtils.FORMAT_SHOW_WEEKDAY or DateUtils.FORMAT_SHOW_DATE or
                                DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_ALL,
                        )
                        UmRow(date, description = REASONS[point.reason]?.let { stringResource(it) }) {
                            val armed = sure == point.at
                            val named = stringResource(R.string.accounts_versions_restore_name, date)
                            UmButton(
                                stringResource(if (armed) R.string.accounts_versions_again else R.string.accounts_versions_restore),
                                {
                                    if (armed) act(AccountsAct.Restore(point.at)) else sure = point.at
                                },
                                Modifier.semantics { if (!armed) contentDescription = named },
                                kind = if (armed) UmButtonKind.Danger else UmButtonKind.Secondary,
                                size = UmButtonSize.Sm,
                                enabled = !busy,
                            )
                        }
                    }
                }
            },
        ),
    )
}
