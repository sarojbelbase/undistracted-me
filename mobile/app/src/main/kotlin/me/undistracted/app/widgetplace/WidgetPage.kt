package me.undistracted.app.widgetplace

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.FeatureEntry
import me.undistracted.app.Nav
import me.undistracted.app.R
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmButton
import me.undistracted.design.ui.UmButtonKind
import me.undistracted.design.ui.UmChip
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSheetGroup
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetLiveBox
import me.undistracted.widgets.core.WidgetSettingsPage

private const val APPEARANCE = "appearance"
internal const val PAGE_TAG = "widget-page"

/** The sizes the preview shows. They change nothing on the home screen. */
internal enum class PreviewSize(val size: DpSize, val label: Int) {
    Small(DpSize(150.dp, 150.dp), R.string.widgetplace_small),
    Medium(DpSize(320.dp, 150.dp), R.string.widgetplace_medium),
    Large(DpSize(320.dp, 300.dp), R.string.widgetplace_large),
}

@Composable
internal fun WidgetPage(key: WidgetPageKey, features: List<FeatureEntry>, workspace: () -> Flow<Workspace>, nav: Nav) {
    val context = LocalContext.current
    val data = remember(context) { AppPlaceData(context) }
    WidgetPageRoute(data, key, features, nav) { type, appWidgetId, openFeature, changeStyle ->
        WidgetSettingsPage(type, appWidgetId, data.settings, openFeature, changeStyle, Modifier.fillMaxWidth())
    }
}

/** [settings] draws the rows of one widget, placed or not. */
@Composable
internal fun WidgetPageRoute(
    data: PlaceData,
    key: WidgetPageKey,
    features: List<FeatureEntry>,
    nav: Nav,
    settings: @Composable (String, Int?, (String, String?) -> Unit, () -> Unit) -> Unit,
) {
    val entry = entryOf(key.type) ?: return
    val placed by data.placed.collectAsStateWithLifecycle(null)
    val ofType = placed.orEmpty().filter { it.type == key.type }
    var chosen by rememberSaveable { mutableStateOf(key.appWidgetId) }
    val selected = ofType.firstOrNull { it.appWidgetId == chosen } ?: ofType.firstOrNull()
    val pinning = rememberPinning(data)
    val built = data.built(key.type)
    val signedIn by produceState(true, data) { value = data.signedIn() }
    val screen = features.firstOrNull { it.id == key.type && it.start != null }

    val openFeature = { id: String, item: String? ->
        val feature = features.firstOrNull { it.id == id }
        val at = feature?.startAt(selected?.profileId, item ?: selected?.instanceId)
        if (at != null) nav.open(at)
    }
    val changeStyle = {
        features.firstOrNull { it.id == APPEARANCE }?.start?.let(nav::open)
        Unit
    }

    // Only the time and date faces show real settings, the others a made up list.
    val real = key.type in REAL_FACES
    val fallback by produceState<Result<WidgetKey?>?>(null, data, key.type) {
        if (real) value = Result.success(data.defaultKey(key.type))
    }
    val previewKey = if (!real) {
        null
    } else {
        selected?.let { WidgetKey(key.type, it.profileId, it.instanceId, JsonObject(emptyMap())) } ?: fallback?.getOrNull()
    }
    // A face with real settings is made once, when it is known whose they are.
    val known = !real || (placed != null && (selected != null || fallback != null))

    var size by rememberSaveable {
        mutableStateOf(if (entry.tall) PreviewSize.Large else PreviewSize.Medium)
    }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize().testTag(PAGE_TAG),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item("head") {
                Row(
                    Modifier.offset(x = (-12).dp),
                    Arrangement.spacedBy(4.dp),
                    Alignment.CenterVertically,
                ) {
                    UmIconButton(UmIcons.ArrowLeft, stringResource(R.string.widgetplace_back), nav::back)
                    Text(stringResource(entry.title), Modifier.semantics { heading() }, style = UmTheme.type.page)
                }
            }
            // Nothing leads here for a widget that is not built.
            if (!built) return@LazyColumn

            item("face") {
                Stage(size.size) { face ->
                    if (known) WidgetLiveBox(key.type, previewLook(), face, previewKey, entry.icon) else Box(face)
                }
            }
            item("sizes") { Sizes(size) { size = it } }
            item("line") {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(stringResource(entry.line), style = UmTheme.type.read)
                    entry.needs?.takeUnless { signedIn }?.let { Text(stringResource(it), style = UmTheme.type.small) }
                }
            }
            item("add") {
                val adding = pinning.adding == key.type
                UmButton(
                    stringResource(
                        when {
                            adding -> R.string.widgetplace_adding
                            ofType.isEmpty() -> R.string.widgetplace_add_home
                            else -> R.string.widgetplace_add_another
                        },
                    ),
                    { pinning.add(key.type) },
                    Modifier.fillMaxWidth(),
                    kind = UmButtonKind.Primary,
                    icon = UmIcons.PlusLg.takeUnless { adding },
                    enabled = !adding,
                )
            }
            if (ofType.size > 1) item("which") { Which(entry, ofType, selected) { chosen = it } }
            item("settings-name") {
                Text(
                    stringResource(R.string.widgetplace_settings),
                    Modifier.padding(top = 20.dp).semantics { heading() },
                    style = UmTheme.type.sheet,
                )
            }
            // Another widget of the type starts with its own rows.
            item("settings-${selected?.appWidgetId}") {
                settings(key.type, selected?.appWidgetId, openFeature, changeStyle)
            }
            if (screen != null) {
                item("open") {
                    UmSheetGroup(Modifier.fillMaxWidth(), seed = "${key.type}-open") {
                        UmRow(
                            stringResource(R.string.widgetplace_open, stringResource(entry.title)),
                            icon = entry.icon,
                            onClick = { openFeature(key.type, null) },
                        )
                    }
                }
            }
            if (ofType.isNotEmpty()) {
                item("remove") { Text(stringResource(R.string.widgetplace_remove), style = UmTheme.type.small) }
            }
        }
        PinningMessages(pinning) { chosen = it.appWidgetId }
    }
}

/** Three small outlines that change only what is shown above. */
@Composable
private fun Sizes(shown: PreviewSize, pick: (PreviewSize) -> Unit) {
    val said = stringResource(R.string.widgetplace_see_size)
    val colors = UmTheme.colors
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(
            Modifier.selectableGroup().semantics { contentDescription = said },
            Arrangement.spacedBy(12.dp),
            Alignment.CenterVertically,
        ) {
            PreviewSize.entries.forEach { size ->
                val name = stringResource(size.label)
                val on = size == shown
                Box(
                    Modifier
                        .size(56.dp, 48.dp)
                        .selectable(on, role = Role.RadioButton) { pick(size) }
                        .semantics { contentDescription = name },
                    Alignment.Center,
                ) {
                    val box = Modifier.size(size.size.width / 8, size.size.height / 8)
                    val shape = RoundedCornerShape(5.dp)
                    Box(
                        if (on) {
                            box.background(colors.pick, shape)
                        } else {
                            box.border(1.5.dp, colors.ink3, shape)
                        },
                    )
                }
            }
        }
        Text(said, style = UmTheme.type.small.copy(textAlign = TextAlign.Center))
    }
}

/** The face at [size], made smaller as a whole only when the pane is narrower. */
@Composable
private fun Stage(size: DpSize, face: @Composable (Modifier) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxWidth(), Alignment.TopCenter) {
        val scale = (maxWidth / size.width).coerceAtMost(1f)
        val width: Dp = size.width * scale
        val height: Dp = size.height * scale
        Box(Modifier.size(width, height)) {
            face(
                Modifier
                    .wrapContentSize(Alignment.TopStart, unbounded = true)
                    .requiredSize(size.width, size.height)
                    .graphicsLayer {
                        scaleX = scale
                        scaleY = scale
                        transformOrigin = TransformOrigin(0f, 0f)
                    },
            )
        }
    }
}

@Composable
private fun Which(entry: CatalogEntry, all: List<PlacedWidget>, selected: PlacedWidget?, choose: (Int) -> Unit) {
    val title = stringResource(entry.title)
    val numbers = numbers(all)
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            stringResource(R.string.widgetplace_which),
            Modifier.semantics { heading() },
            style = UmTheme.type.label,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            all.forEachIndexed { i, widget ->
                // A number when nothing else tells two apart.
                val detail = numbers[widget.appWidgetId]?.toString() ?: widget.detail ?: "${i + 1}"
                UmChip(
                    stringResource(R.string.widgetplace_which_name, title, detail),
                    selected = widget.appWidgetId == selected?.appWidgetId,
                    onClick = { choose(widget.appWidgetId) },
                )
            }
        }
    }
}
