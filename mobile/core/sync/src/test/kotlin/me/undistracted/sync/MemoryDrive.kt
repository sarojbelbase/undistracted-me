package me.undistracted.sync

/** One Drive folder in memory, shared by all devices of a test. */
class MemoryDrive(var clock: () -> Long = { 0 }) : Drive {
    class File(val name: String, var text: String, var md5: String, var at: Long)

    val files = LinkedHashMap<String, File>()
    val calls = mutableListOf<String>()

    /** The connection drops before the call does anything. */
    var fail: (String) -> Boolean = { false }

    /** The write happens, its answer never arrives. */
    var lose: (String) -> Boolean = { false }

    /** Runs before each call, as if the user did something in the middle of a round. */
    var during: suspend (String) -> Unit = {}

    private var n = 0

    val writes get() = calls.count { it == "create" || it == "update" }
    val reads get() = calls.count { it == "read" }

    private suspend fun call(what: String) {
        during(what)
        if (fail(what)) throw SyncError("offline")
        calls += what
    }

    private fun answer(what: String, saved: DriveSaved) = if (lose(what)) throw SyncError("offline") else saved

    private fun save(id: String, name: String, text: String): DriveSaved {
        val md5 = "m${++n}"
        files[id] = File(name, text, md5, clock())
        return DriveSaved(id, md5)
    }

    /** For setting a test up: not counted and never fails. */
    fun seed(name: String, text: String): String = save("f${++n}", name, text).id

    override suspend fun list(): List<DriveFile> {
        call("list")
        return files.map { (id, f) -> DriveFile(id, f.name, f.md5, f.at) }
    }

    override suspend fun read(id: String): String? {
        call("read")
        return files[id]?.text
    }

    override suspend fun create(name: String, text: String): DriveSaved {
        call("create")
        return answer("create", save("f${++n}", name, text))
    }

    override suspend fun update(id: String, text: String): DriveSaved? {
        call("update")
        val file = files[id] ?: return null
        return answer("update", save(id, file.name, text))
    }

    override suspend fun remove(id: String) {
        call("remove")
        files.remove(id)
    }
}
