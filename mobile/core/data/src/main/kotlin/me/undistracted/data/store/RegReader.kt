package me.undistracted.data.store

import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import me.undistracted.sync.Reg
import me.undistracted.sync.Regs

interface RegReader {
    /** The registers, removed ones too, whose path is in the table [prefix] or starts with it. */
    fun table(prefix: String): Flow<Regs>
    suspend fun tableNow(prefix: String): Regs
}

private class Parsed(val raw: String, val reg: Reg?)

/** Rows are parsed once and again only when they change. */
class RoomRegReader(private val db: WorkspaceDb) : RegReader {
    private val parsed = ConcurrentHashMap<String, Parsed>()

    override fun table(prefix: String): Flow<Regs> =
        db.regs().watch(tab(prefix))
            .map { rows -> read(if (rows.any { it.raw.isEmpty() }) db.regs().tab(tab(prefix)) else rows, prefix) }.distinctUntilChanged().flowOn(Dispatchers.IO)

    override suspend fun tableNow(prefix: String): Regs =
        withContext(Dispatchers.IO) { read(db.regs().tab(tab(prefix)), prefix) }

    internal fun forget() = parsed.clear()

    private fun tab(prefix: String) = prefix.substringBefore('/')

    private fun read(rows: List<RegRow>, prefix: String): Regs = buildMap {
        val inPath = '/' in prefix
        for (row in rows) {
            if (inPath && !row.path.startsWith(prefix)) continue
            val known = parsed[row.path]?.takeIf { it.raw == row.raw }
                ?: Parsed(row.raw, row.toReg()).also { parsed[row.path] = it }
            known.reg?.let { put(row.path, it) }
        }
    }
}
