package me.undistracted.data.store

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

// The calls block, so that a transaction can read and write in the middle of itself.
// Make them on Dispatchers.IO.

@Dao
interface RegDao {
    @Query("SELECT * FROM reg")
    fun all(): List<RegRow>

    @Query("SELECT * FROM reg WHERE path = :path")
    fun get(path: String): RegRow?

    /** Paths from [from] up to, not with, [to]. */
    @Query("SELECT * FROM reg WHERE path >= :from AND path < :to")
    fun range(from: String, to: String): List<RegRow>

    @Query("SELECT * FROM reg WHERE tab = :tab")
    fun tab(tab: String): List<RegRow>

    @Query("SELECT * FROM reg WHERE tab = :tab")
    fun watch(tab: String): Flow<List<RegRow>>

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
    @Query("SELECT * FROM cache WHERE `key` = :key")
    fun get(key: String): CacheRow?

    @Query("SELECT * FROM cache WHERE `key` = :key")
    fun watch(key: String): Flow<CacheRow?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: CacheRow)

    @Query("DELETE FROM cache WHERE `key` = :key")
    fun remove(key: String)
}
