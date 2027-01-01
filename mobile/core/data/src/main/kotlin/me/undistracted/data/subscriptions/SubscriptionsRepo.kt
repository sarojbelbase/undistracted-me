package me.undistracted.data.subscriptions

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import me.undistracted.data.repo.ItemCodec
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.Workspace
import me.undistracted.model.subscriptions.Subscription

/** Subscriptions (`sb`) and the one preference that is kept with them (`sm`). */
class SubscriptionsRepo(private val ws: Workspace) {
    private val list = ListRepo(ws, "sb", Codec, newestFirst = false)

    val all: Flow<List<Subscription>> = list.all

    suspend fun now(): List<Subscription> = list.now()

    suspend fun save(item: Subscription) = list.save(item)

    suspend fun remove(id: String): Subscription? = list.remove(id)

    suspend fun restore(item: Subscription) = list.restore(item)

    /** Whether the total per month is shown. It is on until it is turned off. */
    fun showMonthlyTotal(): Flow<Boolean> = ws.regs.table("sm/").map { regs ->
        (regs[PREF]?.value as? JsonPrimitive)?.booleanOrNull ?: true
    }.distinctUntilChanged()

    suspend fun setShowMonthlyTotal(show: Boolean) {
        ws.edits.edit { put(PREF, JsonPrimitive(show)) }
    }

    private companion object {
        const val PREF = "sm/showMonthlyTotal"
    }

    private object Codec : ItemCodec<Subscription> {
        override fun read(json: JsonObject): Subscription? = Subscription.read(json)

        override fun write(item: Subscription, old: JsonObject?): JsonObject = JsonObject(
            (old ?: JsonObject(emptyMap())) + listOf(
                "id" to JsonPrimitive(item.id),
                "presetId" to (item.presetId?.let { JsonPrimitive(it) } ?: JsonNull),
                "name" to JsonPrimitive(item.name),
                "amount" to JsonPrimitive(item.amount),
                "currency" to JsonPrimitive(item.currency),
                "cycle" to JsonPrimitive(item.cycle),
                "startDate" to JsonPrimitive(item.startDate),
                "paused" to JsonPrimitive(item.paused),
            ),
        )

        override fun id(item: Subscription): String = item.id
    }
}

/** The repo of this workspace, made once. */
val Workspace.subscriptions: SubscriptionsRepo get() = repo(SubscriptionsRepo::class) { SubscriptionsRepo(it) }
