package me.undistracted.app.pocket

import androidx.annotation.StringRes
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.ZoneId
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import me.undistracted.app.R
import me.undistracted.data.pocket.PocketRepo
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.model.pocket.PocketItem
import me.undistracted.model.pocket.mergeStates
import me.undistracted.model.pocket.sanitizeImport
import me.undistracted.model.pocket.searchItems

/** What the list shows: all, one kind or one folder. Stored as "", "kind:code" or "folder:<id>". */
internal const val ALL = ""
internal const val KIND = "kind:"
internal const val IN_FOLDER = "folder:"

/** What was just deleted and can come back. [n] tells one delete from the next. */
internal sealed interface Gone {
    val n: Int

    data class Items(val ids: List<String>, val all: Boolean, override val n: Int) : Gone
    data class Folder(val folder: PocketFolder, val items: List<String>, override val n: Int) : Gone
}

/** Words to say once, with the number they count. */
internal data class Message(@StringRes val words: Int = 0, val added: Int? = null)

internal data class PocketState(
    val loading: Boolean = true,
    /** The live items, newest first. */
    val items: List<PocketItem> = emptyList(),
    val folders: List<PocketFolder> = emptyList(),
    val query: String = "",
    val filter: String = ALL,
    val groupBy: String = "date",
    val wrapCode: Boolean = false,
    val defaultFolder: String? = null,
    val now: Long = 0,
    val zone: ZoneId = ZoneId.of("UTC"),
    val gone: Gone? = null,
    val message: Message? = null,
) {
    /** A folder that was deleted elsewhere is no filter any more. */
    val folder: PocketFolder? get() = folders.firstOrNull { IN_FOLDER + it.id == filter }

    /** A search looks at everything, as in the extension. */
    val shown: List<PocketItem> by lazy {
        when {
            query.isNotBlank() -> searchItems(items, folders, query)
            filter.startsWith(KIND) -> items.filter { it.kind == filter.removePrefix(KIND) }
            folder != null -> items.filter { filter.removePrefix(IN_FOLDER) in it.folderIds }
            else -> items
        }
    }
}

internal sealed interface PocketAct {
    data object Back : PocketAct
    data object Add : PocketAct
    data object OpenSettings : PocketAct
    data class Edit(val id: String) : PocketAct
    data object NewFolder : PocketAct
    data class EditFolder(val id: String) : PocketAct
    data class Copy(val text: String) : PocketAct
    data class Open(val url: String) : PocketAct
    data class Query(val text: String) : PocketAct
    data class Filter(val value: String) : PocketAct
    data class GroupBy(val value: String) : PocketAct
    data class Wrap(val on: Boolean) : PocketAct
    data class DefaultFolder(val id: String?) : PocketAct
    data class Delete(val id: String) : PocketAct
    data object DeleteAll : PocketAct
    data class DeleteFolder(val id: String) : PocketAct
    data object Undo : PocketAct
    data object UndoGone : PocketAct
    data object Import : PocketAct
    data object Export : PocketAct
    data object Example : PocketAct
    data class Read(val text: String) : PocketAct
    data class Say(@StringRes val words: Int) : PocketAct
    data object Said : PocketAct
    data object Refresh : PocketAct
}

private fun JsonElement?.text() = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull

internal class PocketModel(
    private val repo: PocketRepo,
    private val now: () -> Long,
    private val zone: () -> ZoneId,
    /** Where a whole file is read and written. */
    private val work: CoroutineDispatcher = Dispatchers.Default,
) : ViewModel() {
    private val shown = MutableStateFlow(PocketState(now = now(), zone = zone()))
    val state: StateFlow<PocketState> = shown.asStateFlow()

    private var deletes = 0

    init {
        // Tombstones older than 30 days go when the library opens, as the extension drops them at load.
        run { repo.purgeTombstones(now()) }
        run {
            combine(repo.liveItems, repo.folders) { items, folders -> items.sortedByDescending { it.updatedAt } to folders }
                .collect { (items, folders) ->
                    shown.update { it.copy(loading = false, items = items, folders = folders, now = now()) }
                }
        }
        run {
            combine(repo.pref("groupBy"), repo.pref("wrapCode"), repo.pref("defaultFolderId")) { group, wrap, folder ->
                Triple(group, wrap, folder)
            }.collect { (group, wrap, folder) ->
                shown.update {
                    it.copy(
                        groupBy = group.text() ?: "date",
                        wrapCode = (wrap as? JsonPrimitive)?.booleanOrNull ?: false,
                        defaultFolder = folder.text(),
                    )
                }
            }
        }
    }

    fun act(act: PocketAct) {
        when (act) {
            is PocketAct.Query -> shown.update { it.copy(query = act.text) }
            is PocketAct.Filter -> shown.update { it.copy(filter = act.value) }
            is PocketAct.GroupBy -> run { repo.setPref("groupBy", JsonPrimitive(act.value)) }
            is PocketAct.Wrap -> run { repo.setPref("wrapCode", JsonPrimitive(act.on)) }
            is PocketAct.DefaultFolder -> run {
                repo.setPref("defaultFolderId", act.id?.let { JsonPrimitive(it) } ?: JsonNull)
            }
            is PocketAct.Delete -> delete(listOf(act.id), all = false)
            PocketAct.DeleteAll -> delete(shown.value.items.map { it.id }, all = true)
            is PocketAct.DeleteFolder -> {
                val folder = shown.value.folders.firstOrNull { it.id == act.id } ?: return
                val items = shown.value.items.filter { act.id in it.folderIds }.map { it.id }
                run {
                    repo.deleteFolder(folder.id)
                    shown.update { it.copy(filter = ALL, gone = Gone.Folder(folder, items, ++deletes)) }
                }
            }
            PocketAct.Undo -> {
                val gone = shown.value.gone ?: return
                shown.update { it.copy(gone = null) }
                run {
                    when (gone) {
                        is Gone.Items -> repo.restoreAll(gone.ids)
                        is Gone.Folder -> bringBack(gone)
                    }
                }
            }
            PocketAct.UndoGone -> shown.update { it.copy(gone = null) }
            is PocketAct.Read -> run { take(act.text) }
            is PocketAct.Say -> shown.update { it.copy(message = Message(act.words)) }
            PocketAct.Said -> shown.update { it.copy(message = null) }
            PocketAct.Refresh -> shown.update { it.copy(now = now(), zone = zone()) }
            // The page does these.
            PocketAct.Back, PocketAct.Add, PocketAct.OpenSettings, PocketAct.NewFolder, PocketAct.Import,
            PocketAct.Export, PocketAct.Example, is PocketAct.Edit, is PocketAct.EditFolder,
            is PocketAct.Copy, is PocketAct.Open,
            -> Unit
        }
    }

    private fun delete(ids: List<String>, all: Boolean) {
        if (ids.isEmpty()) return
        run {
            repo.deleteAll(ids)
            shown.update { it.copy(gone = Gone.Items(ids, all, ++deletes)) }
        }
    }

    private suspend fun bringBack(gone: Gone.Folder) {
        val at = now()
        val old = repo.snapshot()
        repo.write(
            old.copy(
                items = old.items.filter { it.id in gone.items }
                    .map { it.copy(folderIds = (it.folderIds - gone.folder.id) + gone.folder.id, updatedAt = at) },
                folders = listOf(gone.folder.copy(deletedAt = null, updatedAt = at)),
            ),
        )
    }

    private suspend fun take(text: String) = withContext(work) {
        val data = runCatching { Json.parseToJsonElement(text) }.getOrNull() as? JsonObject
        if (data == null || (data["items"] !is JsonArray && data["folders"] !is JsonArray)) {
            shown.update { it.copy(message = Message(R.string.pocket_error_format)) }
            return@withContext
        }
        val incoming = sanitizeImport(data, now())
        repo.write(mergeStates(repo.snapshot(), incoming, now()))
        shown.update { it.copy(message = Message(added = incoming.items.size)) }
    }

    /** The text of pocket.json, as the extension writes it. */
    suspend fun export(): String = withContext(work) {
        val all = repo.snapshot()
        pocketFile(all.items.map { it.toJson() }, all.folders.map { it.toJson() }, now())
    }

    /** A file to try the import with. */
    fun example(): String {
        val at = now()
        fun item(kind: String, text: String, title: String, url: String, age: Long) = newItem(text, at - age, "sample-$kind")!!
            .first.copy(kind = kind, title = title, sourceUrl = url).toJson()
        val day = 86_400_000L
        return pocketFile(
            listOf(
                item("link", "https://developer.mozilla.org", "MDN Web Docs", "https://developer.mozilla.org", day),
                item(
                    "paragraph",
                    "An idea worth keeping: the best way to stay focused is to make distractions one tap further away.",
                    "", "", 2 * day,
                ),
                item("code", "const focus = () => undistract();", "", "", 3 * day),
            ),
            emptyList(),
            at,
        )
    }

    private fun run(block: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                shown.update { it.copy(message = Message(R.string.pocket_failed)) }
            }
        }
    }
}

private val PRETTY = Json { prettyPrint = true }

private fun pocketFile(items: List<JsonObject>, folders: List<JsonObject>, at: Long): String = PRETTY.encodeToString(
    JsonElement.serializer(),
    JsonObject(
        mapOf(
            "schema" to JsonPrimitive(1),
            "items" to JsonArray(items),
            "folders" to JsonArray(folders),
            "updatedAt" to JsonPrimitive(at),
        ),
    ),
)

internal fun newId(): String = UUID.randomUUID().toString()
