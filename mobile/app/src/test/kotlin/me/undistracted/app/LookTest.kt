package me.undistracted.app

import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.awaitCancellation
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.ZoneId
import java.util.concurrent.CopyOnWriteArrayList
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.profile.Account
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.testing.testContext
import me.undistracted.model.look.computeAutoMode
import me.undistracted.widgets.core.RepoWidgetSource
import me.undistracted.widgets.core.WidgetPusher
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private const val NOW = 1_798_761_600_000

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class LookTest {
    private val context = testContext()
    private val graph = context.graph
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val sent = CopyOnWriteArrayList<Int>()
    private lateinit var ws: Workspace

    private val pusher = WidgetPusher(
        context,
        RepoWidgetSource({ graph.appDb.bindings() }, { graph.profiles }, graph.look::own),
        scope,
        alarm = {},
        send = { id, _ -> sent += id },
    )
    private var redrawn = 0

    private val source by lazy {
        LookSource(graph.look, scope, graph.workspace) {
            redrawn++
            pusher.flush()
        }.also { it.watch() }
    }

    @Before
    fun open() = runBlocking { ws = graph.profiles.workspace(graph.profiles.current().id) }

    @After
    fun close() = scope.cancel()

    private suspend fun value(path: String) = ws.regs.tableNow(path.substringBefore('/') + "/")[path]?.value

    private suspend fun dirty() = ws.regs.tableNow("s/").size

    private suspend fun until(check: (Look) -> Boolean) = withTimeout(10_000) { source.look.first(check) }

    private fun text(value: String) = JsonPrimitive(value)

    private fun style(value: String) = JsonObject(mapOf("cardStyle" to text(value)))

    @Test
    fun aChoiceShowsBeforeItIsWritten() = runBlocking {
        val slow = LookSource(graph.look, scope, flow { awaitCancellation() }) {}
        val writing = scope.launch { slow.set("accent", "Blueberry") }
        withTimeout(5_000) { slow.look.first { it.accent == "Blueberry" } }
        writing.cancel()
        writing.join()
        // A write that did not happen is taken back.
        assertEquals("Cocoa", slow.look.value.accent)
    }

    @Test
    fun eachChoiceWritesItsRegister() = runBlocking {
        source.set("mode", "dark")
        source.set("accent", "Blueberry")
        source.set("palette", "dracula")
        source.set("cardStyle", "solid")
        assertEquals(text("dark"), value("s/mode"))
        assertEquals(text("Blueberry"), value("s/accent"))
        assertEquals(text("dracula"), value("s/palette"))
        assertEquals(text("solid"), value("s/cardStyle"))
        until { it == Look("solid", "dark", "Blueberry", "dracula") }
        Unit
    }

    @Test
    fun aDefaultThatWasNeverChosenIsNotWritten() = runBlocking {
        source.set("mode", "light")
        source.set("cardStyle", "paper")
        source.set("accent", "Cocoa")
        source.set("palette", "nord")
        assertTrue(ws.regs.tableNow("s/").isEmpty())
    }

    @Test
    fun aStyleGoesToTheModeItWasPickedIn() = runBlocking {
        source.set("cardStyle", "glass")
        assertEquals(style("glass"), value("s/modePrefs/light"))
        assertNull(value("s/modePrefs/dark"))
        source.set("mode", "dark")
        source.set("cardStyle", "retro")
        assertEquals(style("retro"), value("s/modePrefs/dark"))
        assertEquals(style("glass"), value("s/modePrefs/light"))
    }

    @Test
    fun autoCountsAsDarkAndAnUnknownFieldStays() = runBlocking {
        ws.edits.edit {
            put("s/modePrefs/dark", JsonObject(mapOf("cardStyle" to text("glass"), "later" to text("kept"))))
        }
        source.set("mode", "auto")
        source.set("cardStyle", "retro")
        assertEquals(JsonObject(mapOf("cardStyle" to text("retro"), "later" to text("kept"))), value("s/modePrefs/dark"))
    }

    @Test
    fun aStyleFromSyncShowsWithoutARestart() = runBlocking {
        assertEquals("paper", source.look.value.cardStyle)
        ws.settings.setApp("cardStyle", text("glass"))
        until { it.cardStyle == "glass" }
        // The next start has it before anything else is read.
        assertEquals("glass", LookStore(context).read().cardStyle)
    }

    @Test
    fun comicFromAnOldBrowserReadsAsRetro() = runBlocking {
        ws.settings.setApp("cardStyle", text("comic"))
        until { it.cardStyle == "retro" }
        Unit
    }

    @Test
    fun theOwnLookStaysOnThePhone() = runBlocking {
        source.set("cardStyle", "glass")
        until { it.cardStyle == "glass" }
        val before = dirty()
        val regs = ws.regs.tableNow("s/")

        source.setOwn(true)
        assertTrue(source.own.value)
        assertEquals("glass", source.look.value.cardStyle)
        source.set("cardStyle", "retro")
        source.set("mode", PHONE_MODE)
        assertEquals("retro", source.look.value.cardStyle)
        assertEquals(PHONE_MODE, source.look.value.mode)
        assertEquals("retro", graph.look.own()?.cardStyle)
        assertEquals(before, dirty())
        assertEquals(regs, ws.regs.tableNow("s/"))

        // The computer changes: the phone keeps its own.
        ws.settings.setApp("accent", text("Blueberry"))
        delay(300)
        assertEquals("Cocoa", source.look.value.accent)

        source.setOwn(false)
        assertFalse(source.own.value)
        until { it == Look("glass", "light", "Blueberry", "nord") }
        Unit
    }

    @Test
    fun aModeOfThePhoneNeverSyncs() = runBlocking {
        source.set("mode", PHONE_MODE)
        assertTrue(ws.regs.tableNow("s/").isEmpty())
    }

    @Test
    fun anotherProfileBringsItsLook() = runBlocking {
        source.set("cardStyle", "glass")
        until { it.cardStyle == "glass" }
        val work = graph.profiles.create("Work", "Blue", "briefcase", Account("work@example.com"))!!
        graph.profiles.workspace(work.id).settings.setApp("cardStyle", text("solid"))
        graph.profiles.open(work.id)
        until { it.cardStyle == "solid" }
        graph.profiles.open(ws.profileId)
        until { it.cardStyle == "glass" }
        Unit
    }

    @Test
    fun aChangedLookDrawsEachPlacedWidgetOnce() = runBlocking {
        withContext(Dispatchers.IO) {
            for (id in 1..2) graph.appDb.bindings().put(BindingRow(id, "clock", ws.profileId, "clock", "{}"))
        }
        pusher.flush()
        sent.clear()

        source.set("cardStyle", "glass")
        assertEquals(listOf(1, 2), sent.sorted())
        sent.clear()

        // The same look again: nothing to draw.
        source.setOwn(true)
        assertTrue(sent.isEmpty())
        source.set("cardStyle", "retro")
        assertEquals(listOf(1, 2), sent.sorted())
        sent.clear()
        source.setOwn(false)
        assertEquals(listOf(1, 2), sent.sorted())
        assertEquals(4, redrawn)
    }

    @Test
    fun autoChangesAtTheNextSunTime() {
        val zone = ZoneId.of("Asia/Kathmandu")
        var now = NOW
        repeat(4) {
            val next = nextSun(now, zone)!!
            assertTrue(next > now)
            assertNotEquals(computeAutoMode(next - 1_000, zone), computeAutoMode(next, zone))
            now = next
        }
    }

    @Test
    @Config(sdk = [36], qualifiers = "night")
    fun thePhoneModeFollowsADarkPhone() {
        assertTrue(Look("paper", PHONE_MODE, "Cocoa", "nord").isDark(NOW))
    }

    @Test
    @Config(sdk = [36], qualifiers = "notnight")
    fun thePhoneModeFollowsALightPhone() {
        assertFalse(Look("paper", PHONE_MODE, "Cocoa", "nord").isDark(NOW))
    }

    @Test
    fun theStartPlaceIsKept() {
        assertNull(graph.look.start())
        graph.look.saveStart(Tab.Widgets.name)
        assertEquals("Widgets", LookStore(context).start())
    }
}
