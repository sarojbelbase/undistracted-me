package me.undistracted.sync

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive

/**
 * One piece that syncs, as the extension stores it:
 *
 *     [stamp, value]          a piece that exists, the value may be null
 *     [stamp]                 a piece that was removed
 *     [stamp, value, seen]    a note, with the edits it builds on (value null once removed)
 *
 * The raw array is kept, so nothing in it can get lost.
 */
@JvmInline
value class Reg(val raw: JsonArray) {
    val stamp: String get() = (raw[0] as JsonPrimitive).content

    /** `null` when the array has no value at all. A stored null is `JsonNull`. */
    val value: JsonElement? get() = raw.getOrNull(1)

    val seen: JsonElement? get() = raw.getOrNull(2)

    val isRemoved: Boolean get() = raw.size < 2
}

/** path to register */
typealias Regs = Map<String, Reg>
