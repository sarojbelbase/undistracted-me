package me.undistracted.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@Entity
data class SmokeRow(@PrimaryKey val id: Int, val text: String)

@Dao
interface SmokeDao {
    @Insert
    suspend fun insert(row: SmokeRow)

    @Query("SELECT text FROM SmokeRow WHERE id = :id")
    suspend fun text(id: Int): String
}

@Database(entities = [SmokeRow::class], version = 1, exportSchema = false)
abstract class SmokeDb : RoomDatabase() {
    abstract fun dao(): SmokeDao
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class RoomSmokeTest {
    @Test
    fun opensInMemory() = runTest {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val db = Room.inMemoryDatabaseBuilder(context, SmokeDb::class.java).build()
        db.dao().insert(SmokeRow(1, "kept"))
        assertEquals("kept", db.dao().text(1))
        db.close()
    }
}
