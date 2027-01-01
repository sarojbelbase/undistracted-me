package me.undistracted.data.store

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

// The calls block, so that a transaction can read and write in the middle of itself.
// Make them on Dispatchers.IO.

/**
 * Android reads rows through a window of 2 MB, and a pasted book in a note is more than that.
 * So a long [RegRow.raw] is left out of a query, as an empty text, and read in pieces. A piece
 * is this many characters, of 4 bytes at most.
 */
private const val PIECE = 400_000

private const val COLUMNS = "path, tab, stamp, CASE WHEN length(raw) > $PIECE THEN '' ELSE raw END AS raw, live"

private const val CACHE_COLUMNS =
    "`key`, at, CASE WHEN length(json) > $PIECE THEN '' ELSE json END AS json"

/** [substr] from 1 in steps of [PIECE], until there is no more. */
private fun inPieces(substr: (from: Int) -> String?): String =
    generateSequence(1) { it + PIECE }.map { substr(it).orEmpty() }.takeWhile { it.isNotEmpty() }.joinToString("")

@Dao
interface RegDao {
    @Transaction
    fun all(): List<RegRow> = whole(allCut())

    @Transaction
    fun get(path: String): RegRow? = getCut(path)?.let { whole(listOf(it)).single() }

    /** Paths from [from] up to, not with, [to]. */
    @Transaction
    fun range(from: String, to: String): List<RegRow> = whole(rangeCut(from, to))

    @Transaction
    fun tab(tab: String): List<RegRow> = whole(tabCut(tab))

    /** A long row has an empty `raw` here: read [tab] again then. */
    @Query("SELECT $COLUMNS FROM reg WHERE tab = :tab")
    fun watch(tab: String): Flow<List<RegRow>>

    @Query("SELECT $COLUMNS FROM reg")
    fun allCut(): List<RegRow>

    @Query("SELECT $COLUMNS FROM reg WHERE path = :path")
    fun getCut(path: String): RegRow?

    @Query("SELECT $COLUMNS FROM reg WHERE path >= :from AND path < :to")
    fun rangeCut(from: String, to: String): List<RegRow>

    @Query("SELECT $COLUMNS FROM reg WHERE tab = :tab")
    fun tabCut(tab: String): List<RegRow>

    @Query("SELECT substr(raw, :from, :length) FROM reg WHERE path = :path")
    fun piece(path: String, from: Int, length: Int): String?

    fun whole(rows: List<RegRow>): List<RegRow> = rows.map { row ->
        if (row.raw.isNotEmpty()) row else row.copy(raw = inPieces { piece(row.path, it, PIECE) })
    }

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(rows: List<RegRow>)

    @Query("DELETE FROM reg WHERE path IN (:paths)")
    fun delete(paths: List<String>)
}

@Dao
interface SyncDao {
    @Query("SELECT value FROM meta WHERE `key` = :key")
    fun meta(key: String): String?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun setMeta(row: MetaRow)

    @Query("SELECT * FROM shard WHERE name = :name")
    fun shard(name: String): ShardRow?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun setShard(row: ShardRow)

    @Query("SELECT * FROM drive_file")
    fun files(): List<DriveFileRow>

    @Query("DELETE FROM drive_file")
    fun clearFiles()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun addFiles(rows: List<DriveFileRow>)
}

@Dao
interface CacheDao {
    @Transaction
    fun get(key: String): CacheRow? = getCut(key)?.let { row ->
        if (row.json.isNotEmpty()) row else row.copy(json = inPieces { piece(key, it, PIECE) })
    }

    @Query("SELECT $CACHE_COLUMNS FROM cache WHERE `key` = :key")
    fun getCut(key: String): CacheRow?

    /** A long row has an empty `json` here: [get] it then. */
    @Query("SELECT $CACHE_COLUMNS FROM cache WHERE `key` = :key")
    fun watch(key: String): Flow<CacheRow?>

    @Query("SELECT substr(json, :from, :length) FROM cache WHERE `key` = :key")
    fun piece(key: String, from: Int, length: Int): String?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: CacheRow)

    @Query("DELETE FROM cache WHERE `key` = :key")
    fun remove(key: String)
}
