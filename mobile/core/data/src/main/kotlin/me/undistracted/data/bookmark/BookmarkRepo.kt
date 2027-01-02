package me.undistracted.data.bookmark

import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.bookmark.BOOKMARK_LIMIT
import me.undistracted.model.bookmark.Bookmark

/** The shared bookmarks (`bm`), newest first. The address is the id, as in app/data/sharedBookmarks.js. */
class BookmarkRepo(private val ws: Workspace) {
    private val list = ListRepo(ws, "bm", Codec, newestFirst = true)

    val all: Flow<List<Bookmark>> = list.all

    suspend fun now(): List<Bookmark> = list.now()

    /** A new one goes to the front. One that is there stays as it is. Past the limit the oldest goes. */
    suspend fun add(url: String, title: String, iconMode: String, at: Long) {
        if (list.now().any { it.url == url }) return
        list.save(Bookmark(url, title, iconMode, at))
        list.now().drop(BOOKMARK_LIMIT).forEach { list.remove(it.url) }
    }

    /** Change [old]. With a new address the old one goes, and it is a new one. */
    suspend fun change(old: String, url: String, title: String, iconMode: String) {
        val before = list.now().firstOrNull { it.url == old } ?: return
        list.save(Bookmark(url, title, iconMode, before.addedAt, before.json))
        if (old != url) list.remove(old)
    }

    suspend fun remove(url: String): Bookmark? = list.remove(url)

    suspend fun restore(item: Bookmark) = list.restore(item)

    private object Codec : ItemCodec<Bookmark> {
        override fun read(json: JsonObject): Bookmark? = Bookmark.read(json)

        override fun write(item: Bookmark, old: JsonObject?): JsonObject = JsonObject(
            (old ?: JsonObject(emptyMap())) + listOf(
                "url" to JsonPrimitive(item.url),
                "title" to JsonPrimitive(item.title),
                "iconMode" to JsonPrimitive(item.iconMode),
                "addedAt" to JsonPrimitive(item.addedAt),
            ),
        )

        override fun id(item: Bookmark): String = item.url
    }
}

/** The repo of this workspace, made once. */
val Workspace.bookmarks: BookmarkRepo get() = repo(BookmarkRepo::class) { BookmarkRepo(it) }
