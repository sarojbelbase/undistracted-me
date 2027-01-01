package me.undistracted.data.occasions

import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.occasions.Occasion

/** Special days added by hand (`bd`). The ones from Google Contacts stay on this phone. */
class OccasionsRepo(ws: Workspace) {
    private val list = ListRepo(ws, "bd", Codec, newestFirst = false)

    val all: Flow<List<Occasion>> = list.all

    suspend fun now(): List<Occasion> = list.now()

    suspend fun save(item: Occasion) = list.save(item)

    suspend fun remove(id: String): Occasion? = list.remove(id)

    suspend fun restore(item: Occasion) = list.restore(item)

    private object Codec : ItemCodec<Occasion> {
        override fun read(json: JsonObject): Occasion? = Occasion.read(json)

        override fun write(item: Occasion, old: JsonObject?): JsonObject = JsonObject(
            (old ?: JsonObject(emptyMap())) + listOf(
                "id" to JsonPrimitive(item.id),
                "name" to JsonPrimitive(item.name),
                "type" to JsonPrimitive(item.type),
                "month" to JsonPrimitive(item.month),
                "day" to JsonPrimitive(item.day),
                "_source" to JsonPrimitive(item.source ?: "manual"),
            ),
        )

        override fun id(item: Occasion): String = item.id
    }
}

/** The repo of this workspace, made once. */
val Workspace.occasions: OccasionsRepo get() = repo(OccasionsRepo::class) { OccasionsRepo(it) }
