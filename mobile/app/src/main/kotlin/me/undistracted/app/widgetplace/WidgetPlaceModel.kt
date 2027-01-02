package me.undistracted.app.widgetplace

import android.content.Context
import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.withContext
import me.undistracted.app.graph
import me.undistracted.widgets.WidgetRegistry
import me.undistracted.widgets.core.Bindings
import me.undistracted.widgets.core.Placed
import me.undistracted.widgets.core.SettingsSource
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPins
import kotlinx.serialization.json.JsonObject

internal const val ALL = "all"

/** Faces that show only the time and the date: they are drawn with the real settings. */
internal val REAL_FACES = setOf("clock", "dateToday", "progress")

/** A widget on the home screen. [profileName] is set only with two profiles or more. */
internal data class PlacedWidget(
    val appWidgetId: Int,
    val type: String,
    val profileId: String,
    val instanceId: String,
    val profileName: String? = null,
    val summary: String? = null,
) {
    /** What tells it apart from another of its type. */
    val detail: String? get() = listOfNotNull(profileName, summary).joinToString(", ").ifEmpty { null }
}

/**
 * A number, by id, for each widget that nothing else tells apart from another of its type.
 * It counts the widgets of the type in their order.
 */
internal fun numbers(placed: List<PlacedWidget>): Map<Int, Int> = placed.groupBy { it.type }.values.flatMap { same ->
    same.mapIndexedNotNull { i, widget ->
        (widget.appWidgetId to i + 1).takeIf { same.count { it.detail == widget.detail } > 1 }
    }
}.toMap()

/**
 * The rows of the list, in the order of the catalog: a wide face has a row of its own, two
 * small ones of a group share one when [paired].
 */
internal fun faceRows(entries: List<CatalogEntry>, paired: Boolean): List<List<CatalogEntry>> {
    val rows = mutableListOf<MutableList<CatalogEntry>>()
    val waiting = mutableMapOf<Group, MutableList<CatalogEntry>>()
    for (entry in entries) {
        if (entry.wide || !paired) {
            rows += mutableListOf(entry)
            continue
        }
        val partner = waiting.remove(entry.group)
        if (partner != null) partner += entry else rows += mutableListOf(entry).also { waiting[entry.group] = it }
    }
    return rows
}

/** The words a search looks through. */
internal class Words(val title: String, val line: String, val keywords: String, val group: String, val groupKeywords: String?) {
    private val text = listOfNotNull(title, line, keywords, group, groupKeywords).joinToString(" ").lowercase()

    /** As in the extension: from the start of a word only, so "news" does not find "renews". */
    fun matches(query: String): Boolean {
        val wanted = query.trim().lowercase()
        if (wanted.isEmpty()) return true
        var at = text.indexOf(wanted)
        while (at >= 0 && at > 0 && text.codePointBefore(at).inWord()) at = text.indexOf(wanted, at + 1)
        return at >= 0
    }
}

private val MARKS = setOf(
    Character.NON_SPACING_MARK, Character.COMBINING_SPACING_MARK, Character.ENCLOSING_MARK,
    Character.DECIMAL_DIGIT_NUMBER, Character.LETTER_NUMBER, Character.OTHER_NUMBER,
).map { it.toInt() }.toSet()

private fun Int.inWord() = Character.isLetter(this) || Character.getType(this) in MARKS

internal fun CatalogEntry.words(context: Context) = Words(
    context.getString(title), context.getString(line), context.getString(keywords),
    context.getString(group.label), group.keywords?.let { context.getString(it) },
)

/** What the Widget place reads and asks for. */
internal interface PlaceData {
    /** In the order of the Widget place. */
    val placed: Flow<List<PlacedWidget>>
    val pinned: StateFlow<Placed?>
    fun built(type: String): Boolean
    fun canPin(): Boolean
    suspend fun pin(type: String): Boolean
    fun seen()
    fun refresh()

    /** What a widget of [type] shows before it is placed. */
    suspend fun defaultKey(type: String): WidgetKey?

    /** True when the profile in use has a Google account. */
    suspend fun signedIn(): Boolean
}

internal class AppPlaceData(context: Context) : PlaceData {
    private val context = context.applicationContext
    private val graph = this.context.graph

    /** For [me.undistracted.widgets.core.WidgetSettingsPage]. */
    val settings: SettingsSource get() = graph.widgetPusher

    @OptIn(ExperimentalCoroutinesApi::class)
    override val placed: Flow<List<PlacedWidget>> =
        WidgetPins.placed(this.context).mapLatest(::describe).flowOn(Dispatchers.IO)

    override val pinned: StateFlow<Placed?> get() = WidgetPins.pinned
    override fun built(type: String) = WidgetRegistry.isBuilt(context, type)
    override fun canPin() = WidgetPins.canPin(context)
    override suspend fun pin(type: String) = WidgetPins.pin(context, type)
    override fun seen() = WidgetPins.seen()
    override fun refresh() = WidgetPins.refresh()

    override suspend fun defaultKey(type: String): WidgetKey? = withContext(Dispatchers.IO) {
        val profile = graph.profiles.current().id
        val instance = Bindings.choose(graph.profiles.workspace(profile), type) ?: type
        WidgetKey(type, profile, instance, JsonObject(emptyMap()))
    }

    override suspend fun signedIn(): Boolean = withContext(Dispatchers.IO) { graph.profiles.current().signedIn != null }

    private suspend fun describe(all: List<Placed>): List<PlacedWidget> {
        if (all.isEmpty()) return emptyList()
        val profiles = graph.profiles.list().associateBy { it.id }
        val order = CATALOG.map { it.type }
        return all.sortedWith(compareBy<Placed> { order.indexOf(it.type) }.thenBy { it.appWidgetId }).map { p ->
            val profile = profiles[p.profileId]
            val summary = try {
                profile?.let { WidgetRegistry.spec(p.type)?.summary(graph.profiles.workspace(p.profileId), p.instanceId) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Um", "no summary of ${p.type}: ${e.javaClass.name}")
                null
            }
            PlacedWidget(
                p.appWidgetId, p.type, p.profileId, p.instanceId,
                profileName = profile?.name?.takeIf { profiles.size > 1 },
                summary = summary,
            )
        }
    }
}
