package me.undistracted.app

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.scene.Scene
import androidx.navigation3.scene.SceneStrategy
import androidx.navigation3.scene.SceneStrategyScope
import androidx.navigation3.ui.NavDisplay
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable
import me.undistracted.app.home.PickOne
import me.undistracted.app.home.RecordsScreen
import me.undistracted.app.home.SettingsScreen
import me.undistracted.app.home.TodayScreen
import me.undistracted.app.home.WIDGET_PLACE_HAS_CARDS
import me.undistracted.app.home.WidgetsScreen
import me.undistracted.app.widgetplace.WidgetPage
import me.undistracted.app.widgetplace.WidgetPageKey
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmDivider
import me.undistracted.design.ui.umDuration
import me.undistracted.design.ui.umMarker

/** From this width there is a side rail, and a list keeps its place beside what it opened. */
private val WIDE = 600.dp
private val LIST_WIDTH = 320.dp

@Serializable
data object TodayKey : NavKey

@Serializable
data object RecordsKey : NavKey

@Serializable
data object WidgetsKey : NavKey

@Serializable
data object SettingsKey : NavKey

enum class Tab(val key: NavKey, val title: Int, val icon: Int) {
    Today(TodayKey, R.string.tab_today, UmIcons.HouseFill),
    Records(RecordsKey, R.string.tab_records, UmIcons.Folder2),
    Widgets(WidgetsKey, R.string.tab_widgets, UmIcons.GridFill),
    Settings(SettingsKey, R.string.tab_settings, R.drawable.ic_gear_fill),
}

/** Roots with this metadata stay on screen beside what is opened from them, when there is room. */
private const val LIST = "um-list"
private const val NOTHING = 0

/** The place an entry was opened in. */
private const val TAB = "um-tab"

private const val PAGE_IN_MS = 220
private const val PAGE_OUT_MS = 180
private val PAGE_SLIDE = 32.dp

/** The value is the words of the empty half, [NOTHING] when the list has no rows to pick. */
private fun list(features: List<FeatureEntry>, place: Place) =
    list(R.string.pick_one.takeIf { features.any { it.place == place } })

private fun list(pickOne: Int?) = mapOf(LIST to (pickOne ?: NOTHING))

/** True for a list that has what it opened beside it. */
internal val LocalBeside = compositionLocalOf { false }

/** A screen asked for while the app is already there. Each one is a new object. */
class Asked(val feature: String?, val profile: String?, val instance: String?)

/**
 * The four places, each with its own back stack. Back goes to Today, then leaves the app.
 * [opened] is the id of a feature whose screen is shown first, as a widget asks for it,
 * with the [profile] and [instance] that widget shows.
 */
@Composable
fun AppNav(
    features: List<FeatureEntry>,
    start: Tab = Tab.Today,
    opened: String? = null,
    profile: String? = null,
    instance: String? = null,
    asked: Asked? = null,
    workspace: () -> Flow<Workspace>,
) {
    val target = features.firstOrNull { it.id == opened && it.start != null }
    val targetTab = target?.let { if (it.place == Place.Settings) Tab.Settings else Tab.Records }
    var tab by rememberSaveable { mutableStateOf(targetTab ?: start) }
    val made = Tab.entries.map {
        val first = target?.startAt(profile, instance)?.takeIf { _ -> it == targetTab }
        if (first == null) rememberNavBackStack(it.key) else rememberNavBackStack(it.key, first)
    }
    // The stacks are the same objects for as long as this is shown.
    val stacks = remember { Tab.entries.zip(made).toMap() }

    val nav = remember {
        object : Nav {
            override fun open(key: NavKey) {
                // The same screen is never on top of itself.
                val stack = stacks.getValue(tab)
                if (stack.lastOrNull() != key) stack.add(key)
            }

            override fun back() {
                val stack = stacks.getValue(tab)
                if (stack.size > 1) stack.removeAt(stack.lastIndex) else tab = Tab.Today
            }
        }
    }

    // A screen that is open already stays as it is, with what was typed into it.
    var answered by remember { mutableStateOf<Asked?>(null) }
    LaunchedEffect(asked) {
        if (asked == null || asked === answered) return@LaunchedEffect
        answered = asked
        val feature = features.firstOrNull { it.id == asked.feature && it.start != null } ?: return@LaunchedEffect
        val key = feature.startAt(asked.profile, asked.instance) ?: return@LaunchedEffect
        val next = if (feature.place == Place.Settings) Tab.Settings else Tab.Records
        val stack = stacks.getValue(next)
        val at = stack.indexOf(key)
        while (stack.size > if (at < 0) 1 else at + 1) stack.removeAt(stack.lastIndex)
        if (at < 0) stack.add(key)
        tab = next
    }
    val current = stacks.getValue(tab)

    val provider = remember(features, workspace) {
        entryProvider<NavKey> {
            entry<TodayKey> { TodayScreen(features, workspace, nav) }
            entry<RecordsKey>(metadata = list(features, Place.Records)) {
                RecordsScreen(features, nav, stacks.getValue(Tab.Records).getOrNull(1))
            }
            entry<WidgetsKey>(
                metadata = if (WIDGET_PLACE_HAS_CARDS) list(R.string.widgetplace_pick_one) else emptyMap(),
            ) {
                WidgetsScreen(features, workspace, nav, stacks.getValue(Tab.Widgets).getOrNull(1))
            }
            entry<WidgetPageKey> { WidgetPage(it, features, workspace, nav) }
            entry<SettingsKey>(metadata = list(features, Place.Settings)) {
                SettingsScreen(features, nav, stacks.getValue(Tab.Settings).getOrNull(1))
            }
            features.forEach { with(it) { screens(nav) } }
        }
    }
    // Each place makes its own entries: the same screen in two places is two screens, and a
    // change of place is told from a page that is opened. Each paints the page, as a new one
    // slides over the old.
    val byTab = remember(provider) {
        Tab.entries.associateWith { place ->
            { key: NavKey ->
                val made = provider(key)
                NavEntry(key, "${place.name} ${made.contentKey}", made.metadata + (TAB to place)) {
                    Box(Modifier.fillMaxSize().background(UmTheme.colors.pageBg), propagateMinConstraints = true) {
                        made.Content()
                    }
                }
            }
        }
    }
    // Decorated one by one, so a place that is not shown keeps its state.
    val entries = Tab.entries.associateWith {
        rememberDecoratedNavEntries(
            backStack = stacks.getValue(it),
            entryDecorators = listOf(
                rememberSaveableStateHolderNavEntryDecorator(),
                rememberViewModelStoreNavEntryDecorator(),
            ),
            entryProvider = byTab.getValue(it),
        )
    }
    val shown = entries.getValue(Tab.Today) + if (tab == Tab.Today) emptyList() else entries.getValue(tab)

    val haptic = LocalHapticFeedback.current
    val choose = { next: Tab ->
        if (next != tab) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
        // A second tap on the place goes back to its start.
        if (next == tab) while (current.size > 1) current.removeAt(current.lastIndex)
        tab = next
    }

    BoxWithConstraints(Modifier.fillMaxSize().background(UmTheme.colors.pageBg)) {
        val wide = maxWidth >= WIDE
        val enter = umDuration(PAGE_IN_MS)
        val leave = umDuration(PAGE_OUT_MS)
        val slide = with(LocalDensity.current) { PAGE_SLIDE.roundToPx() }
        val still = EnterTransition.None togetherWith ExitTransition.None
        // Back from the start of a place goes to Today, which is a change of place: nothing moves.
        fun AnimatedContentTransitionScope<Scene<NavKey>>.samePlace() =
            initialState.entries.last().metadata[TAB] == targetState.entries.last().metadata[TAB]
        val back: AnimatedContentTransitionScope<Scene<NavKey>>.() -> ContentTransform = {
            if (leave == 0 || !samePlace()) {
                still
            } else {
                EnterTransition.None togetherWith slideOutHorizontally(tween(leave)) { slide } + fadeOut(tween(leave))
            }
        }
        val display: @Composable (Modifier) -> Unit = { modifier ->
            // Each place has a display of its own, so it is there in the next frame. What it
            // holds is kept by the entries, which are made outside.
            key(tab) { NavDisplay(
                entries = shown,
                modifier = modifier,
                sceneStrategies = if (wide) listOf(TwoPane) else emptyList(),
                transitionSpec = {
                    if (enter == 0) {
                        still
                    } else {
                        // The old page stands still underneath and is not faded.
                        slideInHorizontally(tween(enter)) { slide } + fadeIn(tween(enter)) togetherWith
                            ExitTransition.KeepUntilTransitionsFinished
                    }
                },
                popTransitionSpec = back,
                predictivePopTransitionSpec = { back() },
                onBack = nav::back,
            ) }
        }
        if (wide) {
            Row(Modifier.fillMaxSize()) {
                Rail(tab, choose)
                display(
                    Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.End + WindowInsetsSides.Vertical)),
                )
            }
        } else {
            Column(Modifier.fillMaxSize()) {
                display(
                    Modifier
                        .weight(1f)
                        .consumeWindowInsets(WindowInsets.navigationBars)
                        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Top)),
                )
                Bar(tab, choose)
            }
        }
    }
}

/** The list on the left, the last screen opened from it on the right. */
private object TwoPane : SceneStrategy<NavKey> {
    override fun SceneStrategyScope<NavKey>.calculateScene(entries: List<NavEntry<NavKey>>): Scene<NavKey>? {
        val at = entries.indexOfLast { LIST in it.metadata }
        if (at < 0) return null
        val list = entries[at]
        val detail = entries.lastOrNull().takeIf { at < entries.lastIndex }
        return PaneScene(list, detail, entries.dropLast(1))
    }
}

private data class PaneScene(
    val list: NavEntry<NavKey>,
    val detail: NavEntry<NavKey>?,
    override val previousEntries: List<NavEntry<NavKey>>,
) : Scene<NavKey> {
    // One key for the list, so choosing a row does not animate the whole screen.
    override val key: Any = "pane ${list.contentKey}"
    override val entries = listOfNotNull(list, detail)
    override val content: @Composable () -> Unit = {
        Row(Modifier.fillMaxSize()) {
            Box(Modifier.width(LIST_WIDTH).fillMaxHeight()) {
                CompositionLocalProvider(LocalBeside provides true) { list.Content() }
            }
            Box(Modifier.width(1.dp).fillMaxHeight().background(UmTheme.colors.divider))
            Box(Modifier.weight(1f).fillMaxHeight()) {
                when {
                    detail != null -> Box(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 12.dp)) { detail.Content() }
                    else -> (list.metadata[LIST] as? Int)?.takeIf { it != NOTHING }?.let { PickOne(it) }
                }
            }
        }
    }
}

/** One place of the bar or the rail: its icon on a marker stroke when picked, and its word. */
@Composable
private fun TabItem(tab: Tab, on: Boolean, choose: (Tab) -> Unit, modifier: Modifier) {
    val colors = UmTheme.colors
    val density = LocalDensity.current
    Column(
        modifier.selectable(on, remember { MutableInteractionSource() }, indication = null, role = Role.Tab) { choose(tab) },
        Arrangement.Center,
        Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier.size(52.dp, 28.dp).then(if (on) Modifier.umMarker(tab.name, colors.pick) else Modifier),
            Alignment.Center,
        ) {
            Icon(painterResource(tab.icon), null, Modifier.size(20.dp), tint = if (on) colors.onPick else colors.ink3)
        }
        // The type stops growing where a word would no longer fit a tab.
        CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f))) {
            Text(
                stringResource(tab.title),
                style = UmTheme.type.small.copy(
                    color = if (on) colors.ink1 else colors.ink3,
                    fontWeight = if (on) FontWeight.Bold else FontWeight.Medium,
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** The color of the page, with one pen line on top. */
@Composable
private fun Bar(selected: Tab, choose: (Tab) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        UmDivider(seed = "bar")
        Row(Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.navigationBars).height(64.dp).selectableGroup()) {
            Tab.entries.forEach { TabItem(it, it == selected, choose, Modifier.weight(1f).fillMaxHeight()) }
        }
    }
}

@Composable
private fun Rail(selected: Tab, choose: (Tab) -> Unit) {
    Row(Modifier.fillMaxHeight()) {
        Column(
            Modifier
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Start + WindowInsetsSides.Vertical))
                .width(80.dp)
                .padding(top = 12.dp)
                .selectableGroup(),
        ) {
            Tab.entries.forEach { TabItem(it, it == selected, choose, Modifier.fillMaxWidth().height(64.dp)) }
        }
        Box(Modifier.width(1.dp).fillMaxHeight().background(UmTheme.colors.divider))
    }
}
