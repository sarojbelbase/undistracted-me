package me.undistracted.data.store

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private const val NOW = 1_798_761_600_000
private val ROW = BindingRow(7, "expense", "home", "expense", "{}")

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class RestoredTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    private fun <T> withDb(block: (AppDb) -> T): T = runBlocking(Dispatchers.IO) {
        val db = AppDb.open(context, NOW).first
        try {
            block(db)
        } finally {
            db.close()
        }
    }

    private fun lose(vararg names: String) = names.forEach { File(context.noBackupFilesDir, it).delete() }

    private fun bound() = withDb { it.bindings().all() }

    @Test
    fun aRestoredPhoneForgetsTheWidgetsOfTheOldOne() {
        withDb { it.bindings().put(ROW) }
        assertEquals(listOf(ROW), bound())
        // A backup brings the databases and never these files.
        lose("widgets_here", "device_id")
        assertEquals(emptyList<BindingRow>(), bound())
    }

    @Test
    fun aPhoneThatHadAnIdBeforeKeepsItsWidgets() {
        withDb { it.bindings().put(ROW) }
        DeviceId(context).get()
        lose("widgets_here")
        assertEquals(listOf(ROW), bound())
    }
}
