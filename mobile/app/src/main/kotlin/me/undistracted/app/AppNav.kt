package me.undistracted.app

import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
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
import me.undistracted.design.ui.umDuration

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
    // Decorated one by one, so a place that is not shown keeps its state.
    val entries = Tab.entries.associateWith {
        rememberDecoratedNavEntries(
            backStack = stacks.getValue(it),
            entryDecorators = listOf(
                rememberSaveableStateHolderNavEntryDecorator(),
                rememberViewModelStoreNavEntryDecorator(),
            ),
            entryProvider = provider,
        )
    }
    val shown = entries.getValue(Tab.Today) + if (tab == Tab.Today) emptyList() else entries.getValue(tab)

    val choose = { next: Tab ->
        // A second tap on the place goes back to its start.
        if (next == tab) while (current.size > 1) current.removeAt(current.lastIndex)
        tab = next
    }

    BoxWithConstraints(Modifier.fillMaxSize().background(UmTheme.colors.pageBg)) {
        val wide = maxWidth >= WIDE
        val fade = umDuration(220)
        val display: @Composable (Modifier) -> Unit = { modifier ->
            NavDisplay(
                entries = shown,
                modifier = modifier,
                sceneStrategies = if (wide) listOf(TwoPane) else emptyList(),
                transitionSpec = { fadeIn(tween(fade)) togetherWith fadeOut(tween(fade)) },
                popTransitionSpec = { fadeIn(tween(fade)) togetherWith fadeOut(tween(fade)) },
                onBack = nav::back,
            )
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

@Composable
private fun TabIcon(tab: Tab) = Icon(painterResource(tab.icon), null)

/** Two lines on a narrow phone. The type stops growing where a word would no longer fit a tab. */
@Composable
private fun TabLabel(tab: Tab) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f))) {
        var wrapped by remember { mutableStateOf(false) }
        Text(
            stringResource(tab.title),
            style = UmTheme.type.label,
            maxLines = 2,
            textAlign = if (wrapped) TextAlign.Center else null,
            onTextLayout = { wrapped = it.lineCount > 1 },
        )
    }
}

@Composable
private fun Bar(selected: Tab, choose: (Tab) -> Unit) {
    val colors = UmTheme.colors
    val look = NavigationBarItemDefaults.colors(
        selectedIconColor = colors.onPick, indicatorColor = colors.pick, selectedTextColor = colors.ink1,
        unselectedIconColor = colors.ink4, unselectedTextColor = colors.ink4,
    )
    NavigationBar(containerColor = colors.panelBg) {
        Tab.entries.forEach {
            NavigationBarItem(it == selected, { choose(it) }, { TabIcon(it) }, label = { TabLabel(it) }, colors = look)
        }
    }
}

@Composable
private fun Rail(selected: Tab, choose: (Tab) -> Unit) {
    val colors = UmTheme.colors
    val look = NavigationRailItemDefaults.colors(
        selectedIconColor = colors.onPick, indicatorColor = colors.pick, selectedTextColor = colors.ink1,
        unselectedIconColor = colors.ink4, unselectedTextColor = colors.ink4,
    )
    NavigationRail(containerColor = colors.panelBg) {
        Spacer(Modifier.height(12.dp))
        Tab.entries.forEach {
            NavigationRailItem(it == selected, { choose(it) }, { TabIcon(it) }, label = { TabLabel(it) }, colors = look)
        }
    }
}
