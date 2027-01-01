package me.undistracted.data.pocket

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.pocket.PocketFolder
import me.undistracted.model.pocket.PocketItem
import me.undistracted.model.pocket.PocketSnapshot
import me.undistracted.model.pocket.TOMBSTONE_TTL_MS
import me.undistracted.model.pocket.classifyKind
import me.undistracted.model.pocket.cleanText
import me.undistracted.model.pocket.findDuplicate
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths

/** What [PocketRepo.add] did: a new item ("added") or the one that was there, now at the top ("duplicate"). */
data class Saved(val status: String, val item: PocketItem, val truncated: Boolean = false)

/**
 * Pocket: items (`pi`), folders (`pf`) and preferences (`pm`). Delete only sets `deletedAt`, so the
 * register stays and the other copies see the delete. A tombstone is taken out after 30 days.
 */
class PocketRepo(private val ws: Workspace) {
    private val items = ListRepo(ws, "pi", PocketItemCodec, newestFirst = true)
    private val folderList = ListRepo(ws, "pf", FolderCodec, newestFirst = false)

    /** The items that are not deleted, newest first. */
    val liveItems: Flow<List<PocketItem>> = items.all.map { list -> list.filterNot { it.isDeleted } }.distinctUntilChanged()

    /** The folders that are not deleted, in their order. */
    val folders: Flow<List<PocketFolder>> = folderList.all
        .map { list -> list.filterNot { it.isDeleted }.sortedBy { it.order } }
        .distinctUntilChanged()

    suspend fun liveNow(): List<PocketItem> = items.now().filterNot { it.isDeleted }

    /**
     * Saves a text the way the save flow does: cut to 20,000 characters, kind guessed when none is
     * given, a duplicate moved to the top. `null` when nothing is left after cleaning.
     */
    suspend fun saveText(
        raw: String,
        now: Long,
        newId: () -> String,
        folderId: String? = null,
        kind: String? = null,
        skipDuplicates: Boolean = true,
    ): Saved? {
        val cleaned = cleanText(raw)
        if (cleaned.text.isEmpty()) return null
        val item = PocketItem(
            id = newId(),
            kind = kind ?: classifyKind(cleaned.text),
            text = cleaned.text,
            title = "",
            host = "",
            sourceUrl = "",
            favicon = "",
            folderIds = listOfNotNull(folderId),
            createdAt = now,
            updatedAt = now,
            deletedAt = null,
            json = JsonObject(emptyMap()),
        )
        return add(item, skipDuplicates).copy(truncated = cleaned.truncated)
    }

    /**
     * Adds [item]. With [skipDuplicates], a live item of the same kind and text is not added again:
     * it moves to the top and takes the new update time.
     */
    suspend fun add(item: PocketItem, skipDuplicates: Boolean = true): Saved {
        if (skipDuplicates) {
            val dup = findDuplicate(liveNow(), item)
            if (dup != null) {
                val updated = dup.copy(updatedAt = item.updatedAt)
                val shown = Merge.orderedIds(ws.regs.tableNow("pi/"), "pi", newestFirst = true).map(Paths::decode)
                ws.edits.edit {
                    val path = Paths.of("pi", updated.id)
                    put(path, PocketItemCodec.write(updated, get(path) as? JsonObject))
                    arrange("pi", listOf(updated.id) + shown.filter { it != updated.id })
                }
                return Saved("duplicate", updated)
            }
        }
        items.save(item)
        return Saved("added", item)
    }

    /** Marks a live item deleted. An item that is deleted already is left as it is. */
    suspend fun delete(id: String) = changeItems(listOf(id), deleted = true)

    /** Brings a deleted item back. A live item is left as it is. */
    suspend fun restore(id: String) = changeItems(listOf(id), deleted = false)

    /** [delete] for many, in one edit. */
    suspend fun deleteAll(ids: List<String>) = changeItems(ids, deleted = true)

    /** [restore] for many, in one edit. */
    suspend fun restoreAll(ids: List<String>) = changeItems(ids, deleted = false)

    /** Everything that is stored, with the deleted ones, as an export or an import needs it. */
    suspend fun snapshot(): PocketSnapshot = PocketSnapshot(items.now(), folderList.now())

    /** Writes the items and folders of [next] that differ from what is stored. Nothing is taken out. */
    suspend fun write(next: PocketSnapshot) {
        val old = snapshot()
        val oldItems = old.items.associateBy { it.id }
        val oldFolders = old.folders.associateBy { it.id }
        val changedItems = next.items.filter { oldItems[it.id]?.known() != it.known() }
        val changedFolders = next.folders.filter { oldFolders[it.id]?.known() != it.known() }
        if (changedItems.isEmpty() && changedFolders.isEmpty()) return
        ws.edits.edit {
            for (item in changedItems) {
                val path = Paths.of("pi", item.id)
                put(path, PocketItemCodec.write(item, get(path) as? JsonObject))
            }
            for (folder in changedFolders) {
                val path = Paths.of("pf", folder.id)
                put(path, FolderCodec.write(folder, get(path) as? JsonObject))
            }
        }
    }

    /**
     * The type and folders of a live item, as its menu changes them. A type picked by hand is
     * locked, as in the extension. Nothing is written when nothing differs.
     */
    suspend fun change(id: String, kind: String, folderIds: List<String>, now: Long) {
        val item = liveNow().firstOrNull { it.id == id } ?: return
        if (item.kind == kind && item.folderIds == folderIds) return
        ws.edits.edit {
            val path = Paths.of("pi", id)
            val changed = item.copy(kind = kind, folderIds = folderIds, updatedAt = now)
            val written = PocketItemCodec.write(changed, get(path) as? JsonObject)
            put(path, if (kind == item.kind) written else JsonObject(written + ("kindLocked" to JsonPrimitive(true))))
        }
    }

    /** Saves a folder as it is. */
    suspend fun saveFolder(folder: PocketFolder) = folderList.save(folder)

    /**
     * Deletes a folder. Its items stay: only its id is taken out of their folders, and those items
     * get a new update time.
     */
    suspend fun deleteFolder(id: String) {
        val folder = folderList.now().firstOrNull { it.id == id } ?: return
        if (folder.isDeleted) return
        val affected = items.now().filter { id in it.folderIds }
        ws.edits.edit {
            val at = now
            val path = Paths.of("pf", id)
            put(path, FolderCodec.write(folder.copy(deletedAt = at, updatedAt = at), get(path) as? JsonObject))
            for (item in affected) {
                val itemPath = Paths.of("pi", item.id)
                val updated = item.copy(folderIds = item.folderIds.filter { it != id }, updatedAt = at)
                put(itemPath, PocketItemCodec.write(updated, get(itemPath) as? JsonObject))
            }
        }
    }

    /** Takes the tombstones older than 30 days out of the store, as the extension does. */
    suspend fun purgeTombstones(now: Long) {
        val oldItems = items.now().filter { it.isDeleted && now - it.deletedAt!! > TOMBSTONE_TTL_MS }
        val oldFolders = folderList.now().filter { it.isDeleted && now - it.deletedAt!! > TOMBSTONE_TTL_MS }
        if (oldItems.isEmpty() && oldFolders.isEmpty()) return
        ws.edits.edit {
            for (item in oldItems) remove(Paths.of("pi", item.id))
            for (folder in oldFolders) remove(Paths.of("pf", folder.id))
        }
    }

    /** One preference (`pm/<field>`), or `null` when it is not set. */
    fun pref(field: String): Flow<JsonElement?> = ws.regs.table("pm/").map { regs ->
        regs[Paths.of("pm", field)]?.value
    }.distinctUntilChanged()

    suspend fun setPref(field: String, value: JsonElement) {
        ws.edits.edit { put(Paths.of("pm", field), value) }
    }

    private suspend fun changeItems(ids: List<String>, deleted: Boolean) {
        val wanted = ids.toSet()
        val changing = items.now().filter { it.id in wanted && it.isDeleted != deleted }
        if (changing.isEmpty()) return
        ws.edits.edit {
            val at = now
            for (item in changing) {
                val path = Paths.of("pi", item.id)
                val changed = item.copy(deletedAt = if (deleted) at else null, updatedAt = at)
                put(path, PocketItemCodec.write(changed, get(path) as? JsonObject))
            }
        }
    }
}

private object PocketItemCodec : ItemCodec<PocketItem> {
    override fun read(json: JsonObject): PocketItem? = PocketItem.read(json)

    override fun write(item: PocketItem, old: JsonObject?): JsonObject =
        JsonObject((old ?: JsonObject(emptyMap())) + item.known())

    override fun id(item: PocketItem): String = item.id
}

private object FolderCodec : ItemCodec<PocketFolder> {
    override fun read(json: JsonObject): PocketFolder? = PocketFolder.read(json)

    override fun write(item: PocketFolder, old: JsonObject?): JsonObject =
        JsonObject((old ?: JsonObject(emptyMap())) + item.known())

    override fun id(item: PocketFolder): String = item.id
}

/** The repo of this workspace, made once. */
val Workspace.pocket: PocketRepo get() = repo(PocketRepo::class) { PocketRepo(it) }
