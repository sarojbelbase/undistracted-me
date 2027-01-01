package me.undistracted.sync

/** Stamps sort by time, then counter, then device: `0lq3v2x9k-0001-<device>`. */
object Stamps {
    fun make(ms: Long, count: Int, device: String): String = "${base36(ms.coerceAtLeast(0), 9)}-${base36(count.toLong(), 4)}-$device"

    fun time(stamp: String): Long = number(stamp, 0, 9)

    internal fun count(stamp: String): Int = number(stamp, 10, 14).toInt()

    /** Older than any real edit: for what a device had before it first synced. */
    fun oldest(device: String, ms: Long = 0): String = make(ms, 0, device)

    private fun base36(n: Long, width: Int) = n.toString(36).padStart(width, '0')

    /** `parseInt(stamp.slice(from, to), 36) || 0`: the digits it starts with. */
    private fun number(stamp: String, from: Int, to: Int): Long =
        stamp.drop(from).take(to - from)
            .takeWhile { it in '0'..'9' || it in 'a'..'z' || it in 'A'..'Z' }
            .toLongOrNull(36) ?: 0
}

/**
 * Makes stamps for one round of edits. A stamp is always newer than the one it replaces,
 * even when this device's clock is behind.
 */
class Stamper(private val now: Long, private val device: String) {
    private var count = 0

    /** [old] is the stamp being replaced, if any. */
    fun next(old: String?): String {
        count += 1
        if (!old.isNullOrEmpty() && Stamps.time(old) >= now) {
            return Stamps.make(Stamps.time(old), Stamps.count(old) + 1, device)
        }
        return Stamps.make(now, count, device)
    }
}
