package me.undistracted.sync

import io.kotest.property.Arb
import io.kotest.property.PropTestConfig
import io.kotest.property.arbitrary.long
import io.kotest.property.checkAll
import kotlin.random.Random
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private val DEVICES = listOf("aaaaaaaaaaaa", "bbbbbbbbbbbb", "cccccccccccc")
private val PLAIN = listOf("s/a", "s/b", "tk/1", "tk/2")
private val NOTES = listOf("n/w/1", "n/w/2")
private const val START = 1_800_000_000_000L

/** One edit the way a device records it. `null` removes. */
private fun edit(regs: Regs, path: String, value: JsonElement?, device: String, now: Long): Regs {
    val values = if (value == null) emptyMap() else mapOf(path to value)
    val local = Local(values, covered = if (value == null) listOf(path) else emptyList())
    return Merge.recordEdits(regs, local, device, now).regs
}

private fun Random.value(path: String, text: () -> String): JsonElement? = when {
    nextInt(4) == 0 -> null
    Merge.isNotePath(path) ->
        JsonObject(mapOf("id" to JsonPrimitive(path.substringAfterLast('/')), "text" to JsonPrimitive(text())))
    else -> JsonPrimitive(nextInt(5))
}

/** Three devices that edit and sync as they please, with clocks that stand or run back. */
private fun history(seed: Long): List<Regs> {
    val random = Random(seed)
    val texts = listOf("", " ", "milk", "milk and bread", "bread", "क", "line\nline")
    val devices = MutableList<Regs>(3) { emptyMap() }
    var now = START
    repeat(16) {
        now += random.nextInt(-2, 3)
        val i = random.nextInt(3)
        if (random.nextInt(10) < 3) {
            devices[i] = Merge.join(devices[i], devices[random.nextInt(3)])
        } else {
            val path = (PLAIN + NOTES).random(random)
            devices[i] = edit(devices[i], path, random.value(path) { texts.random(random) }, DEVICES[i], now)
        }
    }
    return devices
}

/** Three devices that edit a common start and never see each other. Every text is its own. */
private fun branches(seed: Long): List<Regs> {
    val random = Random(seed)
    var count = 0
    val text = { "text ${++count}." }
    var base: Regs = emptyMap()
    for (path in NOTES + PLAIN) if (random.nextBoolean()) base = edit(base, path, random.value(path, text), "base", START)
    return DEVICES.map { device ->
        var regs = base
        repeat(random.nextInt(5)) {
            val path = (PLAIN + NOTES).random(random)
            regs = edit(regs, path, random.value(path, text), device, START + random.nextInt(-2, 3))
        }
        regs
    }
}

private fun Regs.noteTexts(): Set<String> = entries
    .filter { Merge.isNotePath(it.key) && Merge.isLive(it.key, it.value) }
    .map { (it.value.value as JsonObject).getValue("text").jsonPrimitive.content }
    .toSet()

/** One of the two was written with the other already there. */
private fun sawTheOther(a: Reg, b: Reg): Boolean {
    val x = a.seen as JsonObject
    val y = b.seen as JsonObject
    fun covers(p: JsonObject, q: JsonObject) =
        q.all { (device, n) -> (p[device]?.jsonPrimitive?.int ?: 0) >= n.jsonPrimitive.int }
    return covers(x, y) || covers(y, x)
}

class MergeLawsTest {
    private fun forAll(law: (Long) -> Unit) = runTest {
        checkAll(PropTestConfig(seed = 20270101), Arb.long(), Arb.long()) { a, b -> law(a * 31 + b) }
    }

    @Test
    fun theOrderOfTwoDoesNotMatter() = forAll { seed ->
        val (a, b, c) = history(seed)
        assertEquals("seed $seed", Merge.join(a, b), Merge.join(b, a))
        assertEquals("seed $seed", Merge.join(b, c), Merge.join(c, b))
    }

    @Test
    fun mergingTwiceChangesNothing() = forAll { seed ->
        val (a, b) = history(seed)
        val once = Merge.join(a, b)
        assertEquals("seed $seed", a, Merge.join(a, a))
        assertEquals("seed $seed", once, Merge.join(once, b))
        assertEquals("seed $seed", once, Merge.join(once, a))
        assertEquals("seed $seed", once, Merge.join(a, once))
    }

    @Test
    fun groupsDoNotMatterForEditsThatDidNotSeeEachOther() = forAll { seed ->
        val (a, b, c) = branches(seed)
        val left = Merge.join(Merge.join(a, b), c)
        assertEquals("seed $seed", left, Merge.join(a, Merge.join(b, c)))
        assertEquals("seed $seed", left, Merge.join(Merge.join(c, a), b))
    }

    /**
     * With notes built on each other, the grouping can decide whether an older text is kept
     * as a copy or a removed note comes back (the extension is the same, see the golden
     * cases). All else is equal, and one more exchange brings both to the same state.
     */
    @Test
    fun groupsOnlyMatterForNotesAndOneExchangeSettlesThem() = forAll { seed ->
        val (a, b, c) = history(seed)
        val left = Merge.join(Merge.join(a, b), c)
        val right = Merge.join(a, Merge.join(b, c))
        val plain = { regs: Regs -> regs.filterKeys { !Merge.isNotePath(it) } }
        assertEquals("seed $seed", plain(left), plain(right))
        val settled = Merge.join(left, right)
        assertEquals("seed $seed", settled, Merge.join(right, left))
        assertEquals("seed $seed", settled, Merge.join(left, settled))
        assertEquals("seed $seed", settled, Merge.join(right, settled))
    }

    @Test
    fun noTextIsLostWhenNobodySawTheOther() = forAll { seed ->
        val (a, b) = branches(seed)
        val out = Merge.join(a, b)
        for (path in NOTES) {
            val mine = a[path] ?: continue
            val theirs = b[path] ?: continue
            // Both wrote a text of their own.
            if (!Merge.isLive(path, mine) || !Merge.isLive(path, theirs) || sawTheOther(mine, theirs)) continue
            val wanted = mapOf(path to mine).noteTexts() + mapOf(path to theirs).noteTexts()
            assertTrue("seed $seed: $wanted not in ${out.noteTexts()}", out.noteTexts().containsAll(wanted))
        }
    }
}
