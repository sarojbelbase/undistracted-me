package me.undistracted.data.store

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext

data class Cached(val at: Long, val json: String)

/** What was fetched for a profile: Google events, tasks, contacts days, unread mail. */
class CacheStore(private val dao: CacheDao) {
    suspend fun get(key: String): Cached? = withContext(Dispatchers.IO) { dao.get(key)?.let { Cached(it.at, it.json) } }

    fun watch(key: String): Flow<Cached?> =
        dao.watch(key)
            .map { cut -> if (cut?.json == "") dao.get(key) else cut }
            .map { row -> row?.let { Cached(it.at, it.json) } }
            .distinctUntilChanged()
            .flowOn(Dispatchers.IO)

    suspend fun put(key: String, json: String, at: Long) =
        withContext(Dispatchers.IO) { dao.put(CacheRow(key, at, json)) }

    suspend fun remove(key: String) = withContext(Dispatchers.IO) { dao.remove(key) }
}
