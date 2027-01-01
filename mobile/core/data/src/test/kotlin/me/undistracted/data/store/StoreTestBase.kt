package me.undistracted.data.store

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.sync.Drive
import me.undistracted.sync.DriveFile
import me.undistracted.sync.DriveSaved
import org.junit.After
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
abstract class StoreTestBase {
    val context: Context = ApplicationProvider.getApplicationContext()
    var now = 1_800_000_000_000L
    var id = "aaaaaaaaaaaa"
    var edited = 0
    val kept = mutableListOf<String>()
    private val opened = mutableListOf<Workspace>()

    fun deviceId() = DeviceId(context) { id }

    fun open(profile: String = "home"): Workspace =
        Workspace.open(context, profile, deviceId(), { now }, { kept += it }, { edited++ }).also(opened::add)

    @After
    fun closeAll() = opened.forEach(Workspace::close)
}

fun json(vararg pairs: Pair<String, String>) = JsonObject(pairs.associate { it.first to JsonPrimitive(it.second) })

fun text(value: String): JsonElement = JsonPrimitive(value)

class FakeDrive : Drive {
    val files = LinkedHashMap<String, Pair<DriveFile, String>>()
    private var n = 0

    private fun save(id: String, name: String, text: String): DriveSaved {
        val md5 = "m${++n}"
        files[id] = DriveFile(id, name, md5, 0) to text
        return DriveSaved(id, md5)
    }

    @Synchronized override fun toString() = files.values.joinToString { it.second }
    override suspend fun list() = synchronized(this) { files.values.map { it.first } }
    override suspend fun read(id: String) = synchronized(this) { files[id]?.second }
    override suspend fun create(name: String, text: String) = synchronized(this) { save("f${++n}", name, text) }
    override suspend fun update(id: String, text: String) = synchronized(this) { files[id]?.let { save(id, it.first.name, text) } }
    override suspend fun remove(id: String) { synchronized(this) { files.remove(id) } }
}
