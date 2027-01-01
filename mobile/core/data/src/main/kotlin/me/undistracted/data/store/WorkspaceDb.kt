package me.undistracted.data.store

import android.content.Context
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteDatabaseCorruptException
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import androidx.room.Room
import androidx.room.RoomDatabase

/** One sync register. [raw] is the whole array as JSON text, so nothing in it can get lost. */
@Entity(tableName = "reg", indices = [Index("tab")])
data class RegRow(
    @PrimaryKey val path: String,
    val tab: String,
    val stamp: String,
    val raw: String,
    val live: Boolean,
)

@Entity(tableName = "shard")
data class ShardRow(
    @PrimaryKey val name: String,
    val dirty: Long,
    val sent: Long,
    val fileId: String?,
    val nonce: String?,
)

@Entity(tableName = "drive_file")
data class DriveFileRow(@PrimaryKey val id: String, val md5: String)

@Entity(tableName = "cache")
data class CacheRow(@PrimaryKey val key: String, val at: Long, val json: String)

@Entity(tableName = "focus_history")
data class FocusRow(@PrimaryKey val id: String, val at: Long, val json: String)

@Entity(tableName = "watch_item")
data class WatchItemRow(@PrimaryKey val id: String, val json: String)

@Entity(tableName = "watch_change", indices = [Index("itemId")])
data class WatchChangeRow(
    @PrimaryKey(autoGenerate = true) val n: Long = 0,
    val itemId: String,
    val at: Long,
    val json: String,
)

/** `joined`, `account` and `device`: the id of the device that wrote this database. */
@Entity(tableName = "meta")
data class MetaRow(@PrimaryKey val key: String, val value: String)

/** The database of one profile. */
@Database(
    entities = [
        RegRow::class, ShardRow::class, DriveFileRow::class, CacheRow::class,
        FocusRow::class, WatchItemRow::class, WatchChangeRow::class, MetaRow::class,
    ],
    version = 1,
    exportSchema = true,
)
abstract class WorkspaceDb : RoomDatabase() {
    abstract fun regs(): RegDao
    abstract fun sync(): SyncDao
    abstract fun cache(): CacheDao

    companion object {
        fun name(profileId: String) = "ws_$profileId.db"

        /** The database and whether a broken one had to be set aside. */
        fun open(context: Context, profileId: String, now: Long): Pair<WorkspaceDb, Boolean> {
            val name = name(profileId)
            return openKeeping(context, name, now) {
                Room.databaseBuilder(context, WorkspaceDb::class.java, name).build()
            }
        }
    }
}

/**
 * Opens the database [name]. One that cannot be opened is renamed, never deleted, and a new
 * one is made. A full disk and the like are thrown: the file is fine then.
 */
internal fun <T : RoomDatabase> openKeeping(context: Context, name: String, now: Long, build: () -> T): Pair<T, Boolean> {
    val file = context.getDatabasePath(name)
    fun opened(): T = build().also { db ->
        try {
            db.openHelper.writableDatabase
        } catch (e: Exception) {
            db.close()
            throw e
        }
    }
    // Looked at first: on a corrupt file Android's own handling would delete it.
    if (!file.exists() || isSound(file.path)) {
        try {
            return opened() to false
        } catch (_: SQLiteDatabaseCorruptException) {
        } catch (_: IllegalStateException) {
            // Room: not a schema it knows.
        }
    }
    for (end in listOf("", "-wal", "-shm", "-journal")) {
        val part = context.getDatabasePath(name + end)
        if (part.exists()) check(part.renameTo(context.getDatabasePath("$name.broken-$now$end"))) { "cannot set the database aside" }
    }
    return opened() to true
}

private fun isSound(path: String): Boolean = try {
    val keep = DatabaseErrorHandler { }
    SQLiteDatabase.openDatabase(path, null, SQLiteDatabase.OPEN_READWRITE, keep).use { db ->
        db.rawQuery("PRAGMA quick_check(1)", null).use { it.moveToFirst() && it.getString(0) == "ok" }
    }
} catch (_: SQLiteDatabaseCorruptException) {
    false
}
