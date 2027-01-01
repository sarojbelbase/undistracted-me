package me.undistracted.sync

/**
 * Where a piece lives in the register map: `<table>/<id>` with ids encoded as the extension
 * encodes them. The path rules of app/sync/map.js.
 */
object Paths {
    fun encode(id: String): String = encodeURIComponent(id)

    fun decode(s: String): String = decodeURIComponent(s)

    /** `of("x", widgetId, expenseId)` is `x/<widget>/<expense>`. Pass ids as they are, not encoded. */
    fun of(table: String, vararg ids: String): String = ids.joinToString("/", prefix = "$table/") { encode(it) }

    /** Which file a piece goes in, so a new task does not send every note again. */
    private val SHARD_OF = mapOf(
        "s" to "setup", "w" to "setup", "ws" to "setup", "l" to "setup", "k" to "setup", "p" to "setup",
        "n" to "notes", "pi" to "pocket", "pf" to "pocket", "pm" to "pocket",
    )

    val SHARDS: List<String> = listOf("setup", "data", "notes", "pocket")

    fun shardOf(path: String): String = SHARD_OF[path.substringBefore('/')] ?: "data"

    /** Pieces that are your content, not how the page looks. */
    fun isContent(path: String): Boolean = shardOf(path) != "setup" || path.startsWith("k/countdown_pinned_")
}
