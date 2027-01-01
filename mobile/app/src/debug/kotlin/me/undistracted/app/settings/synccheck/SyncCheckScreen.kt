package me.undistracted.app.settings.synccheck

import android.content.Context
import android.text.format.DateUtils
import android.text.format.Formatter
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.app.settings.accounts.GoogleSignIn
import me.undistracted.app.settings.accounts.SettingsPage
import me.undistracted.app.settings.accounts.said
import me.undistracted.data.google.GoogleDrive
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.UmNotice
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmTone

private suspend fun parts(context: Context): SyncCheckParts = withContext(Dispatchers.IO) {
    val graph = context.graph
    SyncCheckParts(
        signIn = GoogleSignIn(graph.tokens, graph.online) { graph.play.lastCode },
        drive = { token -> GoogleDrive(graph.api, { token }) },
    )
}

@Composable
internal fun SyncCheckRoute(back: () -> Unit) {
    val context = LocalContext.current.applicationContext
    val model = viewModel { SyncCheckModel { parts(context) } }
    val state by model.state.collectAsStateWithLifecycle()
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        model.act(SyncCheckAct.ScreenAnswer(it.data))
    }
    LaunchedEffect(state.screen) {
        val screen = state.screen ?: return@LaunchedEffect
        model.act(SyncCheckAct.ScreenStarted)
        runCatching { launcher.launch(IntentSenderRequest.Builder(screen).build()) }
            .onFailure { model.act(SyncCheckAct.ScreenFailed) }
    }
    SyncCheckScreen(state, model::act, back)
}

@Composable
internal fun SyncCheckScreen(state: SyncCheckState, act: (SyncCheckAct) -> Unit, back: () -> Unit) {
    val context = LocalContext.current
    SettingsPage(R.string.synccheck_title, back) {
        BasicText(stringResource(R.string.synccheck_fact), style = UmTheme.type.caption)
        UmButton(
            stringResource(if (state.busy) R.string.synccheck_looking else R.string.synccheck_sign_in),
            { act(SyncCheckAct.SignIn) },
            kind = UmButtonKind.Primary,
            enabled = !state.busy,
        )
        state.message?.let { UmNotice(said(it), tone = UmTone.Warn) }
        val files = state.files ?: return@SettingsPage
        if (state.oldOnly) {
            UmNotice(stringResource(R.string.synccheck_old_only), tone = UmTone.Warn)
        } else if (files.isEmpty()) {
            UmNotice(stringResource(R.string.synccheck_none))
        }
        files.forEach { file ->
            val date = DateUtils.formatDateTime(
                context,
                file.at,
                DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_YEAR or DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_ALL,
            )
            UmRow(
                file.name,
                description = stringResource(R.string.synccheck_file, Formatter.formatShortFileSize(context, file.size), date),
            )
            UmDivider(seed = file.name)
        }
    }
}
