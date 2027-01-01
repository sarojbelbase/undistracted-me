package me.undistracted.data.repo

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Edits
import me.undistracted.data.store.RegReader
import me.undistracted.model.shared.Shared
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Regs

private const val TYPES = "notificationTypes"

/** The only group whose parts come and go, see `readLocal` of app/sync/map.js. */
private const val OPTIONS = "notchOptions"

private val INSTANCE_SUFFIX = Regex("""_\d+_[a-z0-9]+\z""")

/**
 * App settings (`s/`) and widget settings (`ws/`), with the extension's defaults filled in.
 * A value equal to its default that was never chosen is not written.
 */
class SettingsRepo(private val edits: Edits, private val regs: RegReader) {
    /**
     * The setting [key] of `APP_SETTINGS_DEFAULTS` through [read], which gets `null` only for
     * a key without a default that was never set. A nested one comes as one object.
     */
    fun <T> app(key: String, read: (JsonElement?) -> T): Flow<T> {
        val path = Paths.of("s", key)
        return regs.table(path).map { appValue(key, path, it) }.distinctUntilChanged().map(read)
    }

    /** A nested setting takes the whole object, and only the parts that differ are written. */
    suspend fun setApp(key: String, value: JsonElement) {
        require(key !in Shared.sync.localSettings) { "$key stays on one device and is not kept here" }
        val path = Paths.of("s", key)
        if (key !in Shared.sync.groups) {
            edits.edit { put(path, value) }
            return
        }
        require(value is JsonObject) { "$key takes an object" }
        val parts = value.mapKeys { "$path/${Paths.encode(it.key)}" }
        val left = if (key != OPTIONS) {
            emptySet()
        } else {
            regs.tableNow("$path/").keys - parts.keys
        }
        edits.edit {
            parts.forEach { (at, part) -> put(at, part) }
            left.forEach { remove(it) }
        }
    }

    /** The settings of one widget: the defaults of its type with what was chosen on top. */
    fun widget(instanceId: String): Flow<JsonObject> {
        val prefix = Paths.of("ws", instanceId) + "/"
        val type = instanceId.replace(INSTANCE_SUFFIX, "")
        val defaults = Shared.defaults.widgets[type].orEmpty() - Shared.sync.localWidgetSettings.toSet()
        return regs.table(prefix).map { table ->
            val chosen = table.filter { (path, reg) -> Merge.isLive(path, reg) }
                .map { (path, reg) -> Paths.decode(path.removePrefix(prefix)) to reg.value!! }
            JsonObject(defaults + chosen)
        }.distinctUntilChanged()
    }

    suspend fun setWidget(instanceId: String, field: String, value: JsonElement) {
        require(field !in Shared.sync.localWidgetSettings) { "$field is not a setting that syncs" }
        edits.edit { put(Paths.of("ws", instanceId, field), value) }
    }

    private fun defaultOf(key: String): JsonElement? =
        if (key == TYPES) {
            JsonObject(Shared.defaults.notificationTypes.mapValues { JsonPrimitive(it.value) })
        } else {
            Shared.defaults.app[key]
        }

    private fun appValue(key: String, path: String, table: Regs): JsonElement? {
        val default = defaultOf(key)
        if (key !in Shared.sync.groups) {
            return table[path]?.takeIf { Merge.isLive(path, it) }?.value ?: default
        }
        val parts = LinkedHashMap((default as? JsonObject).orEmpty())
        for ((at, reg) in table) {
            if (!at.startsWith("$path/")) continue
            val part = Paths.decode(at.substring(path.length + 1))
            if (Merge.isLive(at, reg)) parts[part] = reg.value!! else parts.remove(part)
        }
        return JsonObject(parts)
    }
}
