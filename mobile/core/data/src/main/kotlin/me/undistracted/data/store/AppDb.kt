package me.undistracted.data.store

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import java.io.File
import kotlinx.coroutines.flow.Flow

/** One profile, with the fields of `um_profiles` and whether it is the one in use. */
@Entity(tableName = "profile")
data class ProfileRow(
    @PrimaryKey val id: String,
    val name: String,
    val color: String,
    val icon: String,
    val home: Boolean,
    val guessed: Boolean,
    val createdAt: Long,
    val email: String?,
    val accountName: String?,
    val picture: String?,
    val active: Boolean,
    /** Signed out on this phone. The account stays with the profile. */
    val signedOut: Boolean = false,
)

/** Which record a placed widget shows. [local] is JSON with choices of this phone only. */
@Entity(tableName = "widget_binding")
data class BindingRow(
    @PrimaryKey val appWidgetId: Int,
    val type: String,
    val profileId: String,
    val instanceId: String,
    val local: String,
)

@Entity(tableName = "public_cache")
data class PublicCacheRow(@PrimaryKey val key: String, val at: Long, val json: String)

@Entity(tableName = "fired")
data class FiredRow(@PrimaryKey val key: String, val at: Long)

@Dao
interface ProfileDao {
    @Query("SELECT * FROM profile ORDER BY home DESC, createdAt, id")
    fun all(): List<ProfileRow>

    @Query("SELECT * FROM profile ORDER BY home DESC, createdAt, id")
    fun watch(): Flow<List<ProfileRow>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: ProfileRow)

    @Query("DELETE FROM profile WHERE id = :id")
    fun delete(id: String)
}

@Dao
interface BindingDao {
    @Query("SELECT * FROM widget_binding")
    fun all(): List<BindingRow>

    @Query("SELECT * FROM widget_binding WHERE appWidgetId = :appWidgetId")
    fun get(appWidgetId: Int): BindingRow?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: BindingRow)

    @Query("DELETE FROM widget_binding WHERE appWidgetId = :appWidgetId")
    fun delete(appWidgetId: Int)
}

@Dao
interface PublicCacheDao {
    @Query("SELECT * FROM public_cache WHERE `key` = :key")
    fun get(key: String): PublicCacheRow?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: PublicCacheRow)
}

@Dao
interface FiredDao {
    @Query("SELECT at FROM fired WHERE `key` = :key")
    fun at(key: String): Long?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun put(row: FiredRow)

    @Query("DELETE FROM fired WHERE at < :before")
    fun forget(before: Long)
}

/** The database of the phone. */
@Database(
    entities = [ProfileRow::class, BindingRow::class, PublicCacheRow::class, FiredRow::class],
    version = 1,
    exportSchema = true,
)
abstract class AppDb : RoomDatabase() {
    abstract fun profiles(): ProfileDao
    abstract fun bindings(): BindingDao
    abstract fun publicCache(): PublicCacheDao
    abstract fun fired(): FiredDao

    companion object {
        private const val NAME = "app.db"

        /** In the folder that is never backed up: this app has opened the database on this phone. */
        private const val HERE = "widgets_here"

        /** The database and whether a broken one had to be set aside. */
        fun open(context: Context, now: Long): Pair<AppDb, Boolean> =
            openKeeping(context, NAME, now) { Room.databaseBuilder(context, AppDb::class.java, NAME).build() }
                .also { forgetOldWidgets(context, it.first) }

        /**
         * A database restored from a backup holds the widget ids of another phone, which this
         * one gives out again. Neither the marker nor the device id comes with a backup.
         */
        private fun forgetOldWidgets(context: Context, db: AppDb) {
            val here = File(context.noBackupFilesDir, HERE)
            if (here.exists()) return
            // A phone with a device id made these bindings itself, before there was a marker.
            if (!File(context.noBackupFilesDir, DeviceId.FILE).exists()) {
                db.openHelper.writableDatabase.execSQL("DELETE FROM widget_binding")
            }
            here.createNewFile()
        }
    }
}
