package me.undistracted.widgets.core

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.Workspace
import me.undistracted.sync.Merge
import me.undistracted.sync.Paths
import me.undistracted.sync.Reg

/**
 * Which instance of the extension a placed widget shows, spec section 5.4. Instances are
 * the registers `w/<id>`. Nothing here writes but [newList].
 */
object Bindings {
    private fun path(id: String) = Paths.of("w", id)

    private fun typeOf(path: String, reg: Reg): String? =
        if (!Merge.isLive(path, reg)) null
        else ((reg.value as? JsonObject)?.get("type") as? JsonPrimitive)?.content

    /** The ids of the instances of [type], in the order of the extension. */
    suspend fun instances(ws: Workspace, type: String): List<String> {
        val regs = ws.regs.tableNow("w/")
        return Merge.orderedIds(regs, "w", false)
            .filter { id -> regs["w/$id"]?.let { typeOf("w/$id", it) } == type }
            .map(Paths::decode)
    }

    /**
     * False once the instance was removed. The first widget of a type has the type as its id,
     * and until the extension adds it there is no register at all.
     */
    suspend fun present(ws: Workspace, type: String, instanceId: String): Boolean {
        val path = path(instanceId)
        val reg = ws.regs.tableNow("w/")[path] ?: return instanceId == type
        return typeOf(path, reg) == type
    }

    /** The instance to bind without asking: the only one, or `id = type` when there is none. */
    suspend fun choose(ws: Workspace, type: String): String? {
        val all = instances(ws, type)
        return when (all.size) {
            0 -> type.takeIf { present(ws, type, type) }
            1 -> all.single()
            else -> null
        }
    }

    /** Make a real instance, which the computer shows too. */
    suspend fun newList(
        ws: Workspace,
        type: String,
        now: Long,
        random: () -> String = { (1..4).map { "0123456789abcdefghijklmnopqrstuvwxyz".random() }.joinToString("") },
    ): String {
        val id = "${type}_${now}_${random()}"
        // The first list has no register until somebody makes one. Without it a second list would hide it.
        val first = ws.regs.tableNow("w/")[path(type)] == null
        ws.edits.edit {
            fun make(at: String) = put(path(at), JsonObject(mapOf("id" to JsonPrimitive(at), "type" to JsonPrimitive(type))))
            if (first) make(type)
            make(id)
        }
        return id
    }
}
