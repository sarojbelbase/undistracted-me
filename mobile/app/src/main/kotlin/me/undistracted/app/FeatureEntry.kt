package me.undistracted.app

import android.content.Context
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import me.undistracted.data.store.Workspace
import me.undistracted.design.ui.SheetPaper

/** Where a feature is listed. */
enum class Place { Records, Settings, Hidden }

/** One thing the search found. */
data class SearchHit(val feature: String, val itemId: String, val title: String, val detail: String? = null)

/**
 * What a feature tells Today and Records. A lower [rank] stands higher. [wide] takes a whole
 * row of Records, and the sheet there has [paper]. The flows work off the main thread and do
 * not send the same value twice.
 */
class Glance(
    val wide: Boolean,
    val rank: Int,
    val paper: SheetPaper = SheetPaper.Plain,
    /** The name of the plus, which opens [FeatureEntry.Dialog]. Null: no plus. */
    @param:StringRes val add: Int? = null,
    val record: (Context, Workspace) -> Flow<RecordFacts>,
    /** A null value: nothing today. */
    val today: ((Context, Workspace) -> Flow<TodayFacts?>)? = null,
)

// The words below are finished and in the right language, so the sheets do no work.

/**
 * A sheet of Records. [bars] and [done] go from 0 to 1. [empty] is the verb of a feature with
 * nothing in it, shown in place of the numbers.
 */
data class RecordFacts(
    val figure: String?,
    val line: String?,
    val bars: List<Float> = emptyList(),
    val done: Float? = null,
    val empty: String? = null,
)

/** A sheet of Today, which opens [open]. A lower [rank] stands higher. */
data class TodayFacts(
    val rank: Int,
    val title: String,
    val figure: String? = null,
    val line: String? = null,
    val rows: List<TodayRow> = emptyList(),
    val open: NavKey,
)

/** One line of a sheet of Today. [done] null: it cannot be checked. */
data class TodayRow(
    val id: String,
    val text: String,
    val detail: String?,
    val done: Boolean?,
    val check: (suspend () -> Unit)? = null,
    val undo: (suspend () -> Unit)? = null,
)

/** What a screen can do with navigation. */
interface Nav {
    fun open(key: NavKey)
    fun back()
}

/** One feature of the app. Each lives in its own folder and is listed in [FeatureRegistry]. */
interface FeatureEntry {
    /** The widget type of the extension. It is the extra `feature` of the intents. */
    val id: String

    @get:StringRes
    val title: Int

    @get:DrawableRes
    val icon: Int

    val place: Place get() = Place.Hidden

    /** The screen its row in Records or Settings opens. */
    val start: NavKey? get() = null

    /** [start] as a widget asks for it: of its [profile] and its [instance]. */
    fun startAt(profile: String?, instance: String?): NavKey? = start

    fun search(ws: Workspace, text: String): Flow<List<SearchHit>> = flowOf(emptyList())

    fun EntryProviderScope<NavKey>.screens(nav: Nav) {}

    val glance: Glance? get() = null

    /** Add ([itemId] null) or edit. */
    @Composable
    fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) {
        LaunchedEffect(Unit) { close() }
    }
}
