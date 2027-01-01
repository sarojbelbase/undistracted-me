package me.undistracted.data.store

import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.security.SecureRandom

private val ID = Regex("[0-9a-f]{12}")

private fun randomId(): String =
    ByteArray(6).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }

/** The sync id of this phone. It is in a file that Android never backs up. */
class DeviceId(context: Context, private val newId: () -> String = ::randomId) {
    private val file = AtomicFile(File(context.noBackupFilesDir, FILE))

    /** Made on first use. */
    fun get(): String = synchronized(LOCK) {
        val stored = try {
            file.readFully().decodeToString()
        } catch (_: FileNotFoundException) {
            ""
        }
        if (ID.matches(stored)) stored else newId().also(::write)
    }

    fun set(id: String) = synchronized(LOCK) { write(id) }

    private fun write(id: String) {
        val out = file.startWrite()
        try {
            out.write(id.encodeToByteArray())
            file.finishWrite(out)
        } catch (e: Exception) {
            file.failWrite(out)
            throw e
        }
    }

    internal companion object {
        const val FILE = "device_id"
        private val LOCK = Any()
    }
}
