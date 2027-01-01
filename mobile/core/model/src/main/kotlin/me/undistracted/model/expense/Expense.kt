package me.undistracted.model.expense

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.ZoneId
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import me.undistracted.model.time.onDay

// One expense (`x/<widgetId>/<id>`). The names and rules are those of app/widgets/expense/useExpenses.js.

const val MAX_NOTE_LENGTH = 100

/**
 * One expense. [json] is the object as it was read, with the fields this app does not know.
 * A field that is `null` here is not stored.
 */
data class Expense(
    val id: String,
    val amount: Double?,
    val currency: String?,
    val category: String?,
    val note: String?,
    val createdAt: Long?,
    val json: JsonObject,
) {
    /** [amount] as it counts in totals and on screen: an entry without a usable one counts as 0. */
    val value: Double get() = amount?.takeIf { it.isFinite() } ?: 0.0

    /** The stored object [old] (or [json]) with the known fields set: the others stay as they are. */
    fun merged(old: JsonObject?): JsonObject {
        val fields = LinkedHashMap<String, JsonElement>(old ?: json)
        fun set(key: String, value: JsonElement?) {
            if (value == null) fields.remove(key) else fields[key] = value
        }
        set("id", JsonPrimitive(id))
        // JSON cannot hold a number that is not finite, so what is stored stays.
        if (amount?.isFinite() != false) set("amount", amount?.let(::JsonPrimitive))
        set("currency", currency?.let(::JsonPrimitive))
        set("category", category?.let(::JsonPrimitive))
        set("note", note?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive))
        set("createdAt", createdAt?.let(::JsonPrimitive))
        return JsonObject(fields)
    }

    /**
     * Port of updateExpense: the fields given change, the id, the currency and the time of day
     * stay. `null` when the amount is not above 0 (the extension does not save then).
     * A [note] of `""` removes the note. A [date] is "YYYY-MM-DD".
     */
    fun edited(amount: Double?, category: String?, note: String?, date: String?, zone: ZoneId): Expense? {
        var next = this
        if (amount != null) {
            val rounded = roundAmount(amount)
            if (!rounded.isFinite() || rounded <= 0) return null
            next = next.copy(amount = rounded)
        }
        if (!category.isNullOrEmpty()) next = next.copy(category = category)
        if (note != null) next = next.copy(note = cleanNote(note))
        if (!date.isNullOrEmpty()) next = next.copy(createdAt = createdAt?.let { onDay(date, it, zone) })
        return next
    }

    companion object {
        /** Lenient, as the extension reads its own data: `null` only when there is no id. */
        fun read(json: JsonObject): Expense? {
            val id = json.text("id") ?: return null
            return Expense(
                id = id,
                amount = json.number("amount"),
                currency = json.text("currency"),
                category = json.text("category"),
                note = json.text("note"),
                createdAt = json.long("createdAt"),
                json = json,
            )
        }
    }
}

/**
 * Port of addExpense: the expense the add dialog makes. `null` when the amount is not above 0 or
 * there is no category. [date] is "YYYY-MM-DD" or `null` for [now]. The note is cut to 100 characters
 * and left out when empty.
 */
fun newExpense(
    amount: Double,
    currency: String?,
    category: String?,
    note: String,
    date: String?,
    now: Long,
    zone: ZoneId,
    newId: () -> String,
): Expense? {
    if (!amount.isFinite() || !(amount > 0) || category.isNullOrEmpty()) return null
    return Expense(
        id = newId(),
        amount = roundAmount(amount),
        currency = currency,
        category = category,
        note = cleanNote(note),
        createdAt = if (date.isNullOrEmpty()) now else onDay(date, now, zone),
        json = JsonObject(emptyMap()),
    )
}

/** Two decimals, as `Number(x.toFixed(2))` of the extension gives. */
fun roundAmount(amount: Double): Double =
    if (amount.isFinite()) BigDecimal(amount).setScale(2, RoundingMode.HALF_UP).toDouble() else amount

/** Trimmed and cut to 100 characters; `null` when nothing is left. */
private fun cleanNote(note: String): String? = note.trim().take(MAX_NOTE_LENGTH).ifEmpty { null }

private fun JsonObject.text(field: String): String? =
    (this[field] as? JsonPrimitive)?.takeIf { it.isString }?.content

private fun JsonObject.number(field: String): Double? =
    (this[field] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull

private fun JsonObject.long(field: String): Long? =
    (this[field] as? JsonPrimitive)?.takeIf { !it.isString }?.longOrNull
