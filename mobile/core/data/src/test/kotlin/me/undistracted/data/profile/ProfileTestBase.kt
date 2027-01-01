package me.undistracted.data.profile

import android.content.Context
import android.content.ContextWrapper
import java.io.File
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.google.UserInfo
import me.undistracted.data.store.AppDb
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.StoreTestBase
import me.undistracted.data.store.Workspace
import me.undistracted.data.store.json
import me.undistracted.data.sync.FirstSync
import me.undistracted.sync.Merge
import org.junit.After

abstract class ProfileTestBase : StoreTestBase() {
    private var ids = 0
    var appDb: AppDb? = null
        private set
    private var repo: ProfileRepo? = null
    private var other: ProfileRepo? = null

    val profiles: ProfileRepo
        get() = repo ?: ProfileRepo(context, AppDb.open(context, now).first.also { appDb = it }, deviceId(), { now })
            .also { repo = it }

    fun newId() = "n${++ids}"

    val sync get() = FirstSync(profiles, { now }, ::newId)

    val me = UserInfo("Test Person", "test@example.com", null)
    val work = UserInfo("Test Work", "work@example.org", null)

    /** Another device: its own id, its own databases. */
    fun computer(): Workspace {
        val dir = File(context.noBackupFilesDir, "computer").apply { mkdirs() }
        val apart: Context = object : ContextWrapper(context) {
            override fun getNoBackupFilesDir() = dir
        }
        return Workspace.open(context, "computer", DeviceId(apart) { "cccccccccccc" }, { now }, { }, { })
            .also { computers += it }
    }

    private val computers = mutableListOf<Workspace>()

    suspend fun Workspace.addTask(id: String, text: String) = edits.edit { put("tk/$id", json("id" to id, "text" to text)) }

    suspend fun Workspace.addNote(id: String, text: String) =
        edits.edit { putNote("n/notes/$id", json("id" to id, "text" to text), null) }

    /** The live values of a table, as their "text" or the value itself. */
    suspend fun Workspace.shown(table: String): Map<String, String> = regs.tableNow(table)
        .filter { (path, reg) -> !path.endsWith("/~") && Merge.isLive(path, reg) }
        .mapValues { (_, reg) ->
            when (val v = reg.value) {
                is JsonObject -> (v["text"] as? JsonPrimitive)?.content ?: v.toString()
                is JsonPrimitive -> v.content
                else -> v.toString()
            }
        }

    @After
    fun closeProfiles() {
        computers.forEach(Workspace::close)
        repo?.close()
        other?.close()
        appDb?.close()
    }
}
