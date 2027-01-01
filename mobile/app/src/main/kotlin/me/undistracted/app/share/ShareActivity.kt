package me.undistracted.app.share

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import me.undistracted.app.Graph
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.app.isDark
import me.undistracted.app.pocket.defaultFolder
import me.undistracted.app.pocket.newId
import me.undistracted.app.pocket.save
import me.undistracted.data.pocket.PocketRepo
import me.undistracted.data.pocket.pocket
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmButtonSize
import me.undistracted.design.ui.UmChip
import me.undistracted.model.pocket.MAX_TEXT_LENGTH
import me.undistracted.model.pocket.PocketFolder

private const val SHOWN_FOR_MS = 3_000L

/** More than is kept, so that the cut to 20,000 is told. Nothing beyond it is looked at. */
private const val READ_LIMIT = MAX_TEXT_LENGTH * 2

/** What another app sent: untrusted, and only ever text. */
internal data class Shared(val text: String, val title: String) {
    companion object {
        fun from(intent: Intent): Shared? {
            val name = when (intent.action) {
                Intent.ACTION_SEND -> Intent.EXTRA_TEXT
                Intent.ACTION_PROCESS_TEXT -> Intent.EXTRA_PROCESS_TEXT
                else -> return null
            }
            // Extras of another app may not even unpack.
            return runCatching {
                val text = intent.getCharSequenceExtra(name)?.take(READ_LIMIT)?.toString().orEmpty()
                val title = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.take(300)?.toString().orEmpty()
                Shared(text, title).takeIf { text.isNotBlank() }
            }.getOrNull()
        }
    }
}

internal data class ShareState(
    val words: Int? = null,
    val preview: String = "",
    val folders: List<PocketFolder> = emptyList(),
    val chosen: List<String> = emptyList(),
    /** A new save can be taken back. */
    val fresh: Boolean = false,
    val done: Boolean = false,
)

/** Saves at once, and only once: rotation keeps this model, a new process finds the saved id. */
internal class ShareModel(private val handle: SavedStateHandle, private val graph: Graph, private val shared: Shared) : ViewModel() {
    private val shown = MutableStateFlow(ShareState())
    val state: StateFlow<ShareState> = shown.asStateFlow()

    private var repo: PocketRepo? = null
    private var id: String? = null

    init {
        run {
            val open = withContext(Dispatchers.IO) { graph.profiles.workspace(graph.profiles.current().id).pocket }
            repo = open
            val before: String? = handle["id"]
            var words = handle["words"] ?: R.string.pocket_saved
            var fresh = handle["fresh"] ?: false
            val item = if (before != null) {
                open.liveNow().firstOrNull { it.id == before }
            } else {
                val saved = open.save(shared.text, graph.now(), newId(), shared.title, open.defaultFolder())
                fresh = saved?.status == "added"
                words = when {
                    saved?.truncated == true -> R.string.pocket_trimmed
                    saved?.status == "duplicate" -> R.string.pocket_duplicate
                    else -> R.string.pocket_saved
                }
                saved?.item
            }
            if (item == null) {
                shown.update { it.copy(done = true) }
                return@run
            }
            id = item.id
            handle["id"] = item.id
            handle["words"] = words
            handle["fresh"] = fresh
            shown.update {
                it.copy(
                    words = words,
                    preview = item.text.take(200),
                    folders = open.folders.first(),
                    chosen = item.folderIds,
                    fresh = fresh,
                )
            }
        }
    }

    fun toggle(folder: String) {
        val open = repo ?: return
        val wanted = id ?: return
        val chosen = shown.value.chosen.let { if (folder in it) it - folder else it + folder }
        shown.update { it.copy(chosen = chosen) }
        run {
            val item = open.liveNow().firstOrNull { it.id == wanted } ?: return@run
            open.change(wanted, item.kind, chosen, graph.now())
        }
    }

    fun undo() {
        val open = repo ?: return
        val wanted = id ?: return
        run {
            open.delete(wanted)
            shown.update { it.copy(done = true) }
        }
    }

    private fun run(block: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Nothing is logged: the text is the person's.
                shown.update { it.copy(words = R.string.pocket_failed, fresh = false, folders = emptyList()) }
            }
        }
    }
}

/**
 * Text that was shared with Pocket or picked with "process text" is saved at once, and a small
 * card says so. Open to every app, so what comes in is treated as text and nothing else: it is
 * cut to 20,000 characters and only http and https addresses are links.
 */
class ShareActivity : ComponentActivity() {
    private val model: ShareModel by viewModels {
        viewModelFactory {
            initializer { ShareModel(createSavedStateHandle(), graph, Shared.from(intent)!!) }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Shared.from(intent) == null) {
            finish()
            return
        }
        val look = graph.look.read()
        val dark = look.isDark(graph.now())
        val bars = if (dark) {
            SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        enableEdgeToEdge(bars, bars)
        val shown = model
        setContent {
            UmTheme(look, dark) {
                val state by shown.state.collectAsStateWithLifecycle()
                LaunchedEffect(state.done) { if (state.done) finish() }
                if (state.words != null) SavedCard(state, shown::toggle, shown::undo, ::finish)
            }
        }
    }
}

/** It leaves by itself after 3 seconds of being left alone, longer when the phone asks for more time. */
@Composable
internal fun SavedCard(state: ShareState, toggle: (String) -> Unit, undo: () -> Unit, close: () -> Unit) {
    var touches by remember { mutableIntStateOf(0) }
    val accessibility = LocalAccessibilityManager.current
    LaunchedEffect(touches) {
        delay(accessibility?.calculateRecommendedTimeoutMillis(SHOWN_FOR_MS, containsText = true, containsControls = true) ?: SHOWN_FOR_MS)
        close()
    }
    val colors = UmTheme.colors
    Box(
        Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { close() } },
        Alignment.BottomCenter,
    ) {
        val shape = RoundedCornerShape(16.dp)
        Column(
            Modifier
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(12.dp)
                .widthIn(max = 480.dp)
                .fillMaxWidth()
                .clip(shape)
                .background(colors.modalBg.copy(alpha = 1f))
                // Any touch on the card gives it its 3 seconds again.
                .pointerInput(Unit) {
                    awaitPointerEventScope {
                        while (true) {
                            awaitPointerEvent(PointerEventPass.Initial)
                            touches++
                        }
                    }
                }
                .pointerInput(Unit) { detectTapGestures {} }
                .padding(16.dp),
            Arrangement.spacedBy(8.dp),
        ) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                BasicText(
                    stringResource(state.words ?: R.string.pocket_saved),
                    Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                    UmTheme.type.heading,
                )
                if (state.fresh) {
                    UmButton(stringResource(R.string.pocket_undo), undo, kind = UmButtonKind.Ghost, size = UmButtonSize.Sm)
                }
            }
            if (state.preview.isNotEmpty()) {
                BasicText(state.preview, style = UmTheme.type.caption, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (state.folders.isNotEmpty()) {
                FlowRow(
                    Modifier.heightIn(max = 160.dp).verticalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    for (folder in state.folders) {
                        UmChip(folder.name, selected = folder.id in state.chosen, onClick = { toggle(folder.id) })
                    }
                }
            }
        }
    }
}
