package me.undistracted.sync

data class DriveFile(val id: String, val name: String, val md5: String, val at: Long)

data class DriveSaved(val id: String, val md5: String)

/** [code]: signed_out, no_access, full, offline, newer or legacy_only. */
class SyncError(val code: String) : Exception(code)

/** The app data folder. [read] and [update] give `null` when the file is gone. */
interface Drive {
    suspend fun list(): List<DriveFile>
    suspend fun read(id: String): String?
    suspend fun create(name: String, text: String): DriveSaved
    suspend fun update(id: String, text: String): DriveSaved?
    suspend fun remove(id: String)
}
