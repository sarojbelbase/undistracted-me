package me.undistracted.widgets

import android.app.Activity
import android.app.Application
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.notes.notes
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.model.notes.LineKind
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WIDGET_ROWS
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPusher
import me.undistracted.widgets.notes.NotesData
import me.undistracted.widgets.notes.NotesWidget
import me.undistracted.widgets.notes.StepNote
import me.undistracted.widgets.notes.TickNote
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], application = TestApp::class, qualifiers = "w411dp-h891dp-420dpi")
class NotesWidgetTest : CoreTest() {
    private val key = WidgetKey("notes", "home", "notes", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    private val shop = "Shop\n\n- [ ] milk\n- [ ] **bread**\nand `tea`"

    private fun save(id: String, text: String, into: Workspace = ws) = runBlocking {
        val notes = into.notes("notes")
        notes.save(id, text, notes.registerNow(id))
        now += 1000
    }

    private fun data(key: WidgetKey = this.key) = runBlocking { NotesWidget.data(ws, key, now, zone) }

    private fun texts() = runBlocking { ws.notes("notes").now().map { it.text } }

    private fun local(vararg parts: Pair<String, JsonPrimitive>) = key.copy(local = JsonObject(mapOf(*parts)))

    private fun notesPusher(): WidgetPusher =
        WidgetPusher(context, source(), kotlinx.coroutines.GlobalScope, { NotesWidget.takeIf { s -> s.type == it } }, wait = 50) { id, _ -> sent += id }
            .also { (context.applicationContext as TestApp).widgetPusher = it }

    private fun place() = bindings.put(BindingRow(7, "notes", "home", "notes", "{}"))

    private fun step(by: Int) = runBlocking { StepNote().perform(context, 7, actionParametersOf(StepNote.BY to by)) }

    private fun tick(id: String, line: Int, words: String, on: Boolean) = runBlocking {
        TickNote().perform(
            context,
            7,
            actionParametersOf(
                TickNote.NOTE to id, TickNote.LINE to line, TickNote.MARK to words.hashCode(), TickNote.ON to on,
            ),
        )
    }

    private fun kept() = (Json.parseToJsonElement(bindings.get(7)!!.local) as JsonObject)["index"]

    @Test
    fun pictures() = WidgetShots.sheet(NotesWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(NotesWidget)

    @Test
    fun noNotesAndOneBlankNoteAreEmpty() {
        assertEquals(NotesData(), data())
        save("a", "x")
        save("a", "")
        assertEquals(NotesData(), data())
    }

    @Test
    fun theFirstLineIsTheTitleAndSignsAreNotShown() {
        save("a", shop)
        val shown = data()
        assertEquals("Shop", shown.title)
        assertEquals(listOf("milk", "bread", "and tea"), shown.rows.map { it.text })
        assertEquals(listOf(2, 3, 4), shown.rows.map { it.line })
        // A note that starts with a list has no title, so that its first item can be ticked.
        save("a", "- [ ] milk\n- eggs")
        assertEquals("", data().title)
        assertEquals(LineKind.Check, data().rows.first().kind)
    }

    @Test
    fun aLongNoteIsCutAndTidyAtEverySize() {
        val word = "x".repeat(900)
        val long = "$word\n" + "- [ ] $word\n" + ("किराना " + "long text ".repeat(20) + "\n```\ncode of the day\n```\n> quote\n").repeat(100)
        assertTrue(long.length >= 20_000)
        save("a", long)
        val shown = data()
        assertEquals(WIDGET_ROWS, shown.rows.size)
        assertTrue(shown.title.length <= 500 && shown.rows.all { it.text.length <= 500 })
        val odd = mapOf(
            "long" to shown,
            "one word" to NotesData("a", word, index = 0, total = 1),
            "many notes, no title" to shown.copy(title = "", index = 998, total = 999),
        )
        for (scale in listOf(1f, 2f)) {
            WidgetShots.withFontScale(scale) {
                for ((name, data) in odd) {
                    try {
                        WidgetShots.assertTidy { w, h -> WidgetShots.Sample(NotesWidget, data, w, h) }
                    } catch (e: AssertionError) {
                        throw AssertionError("$name at font $scale: ${e.message}", e)
                    }
                }
            }
        }
    }

    @Test
    fun aPhoneThatHidesTextIsSentNone() {
        save("a", "Secret plan\n- [ ] quiet part")
        val hidden = data(local("hide" to JsonPrimitive(true)))
        val sent = Json.encodeToString(NotesData.serializer(), hidden)
        assertTrue(sent, "Secret" !in sent && "quiet" !in sent)
        assertTrue(hidden.hidden && hidden.total == 1)
    }

    @Test
    fun previousAndNextMoveTheShownNoteOfThisPhoneOnly() {
        save("a", "one")
        save("b", "two")
        save("c", "three")
        place()
        notesPusher()
        val before = runBlocking { registers() }
        step(-1)
        assertEquals(JsonPrimitive(0), kept())
        step(1)
        step(1)
        step(1)
        assertEquals(JsonPrimitive(2), kept())
        assertEquals("three", data(local("index" to JsonPrimitive(2))).title)
        assertTrue(sent.isNotEmpty())
        assertEquals(before, runBlocking { registers() })
        // Notes were removed elsewhere: the last one there is.
        runBlocking { ws.notes("notes").remove("c") }
        assertEquals("two", data(local("index" to JsonPrimitive(2))).title)
    }

    @Test
    fun tickingALineChangesOnlyThatLineAndAsksForASync() {
        var asked = 0
        val counted = Workspace.open(context, "home", DeviceId(context) { "aaaaaaaaaaaa" }, { now }, {}, { asked++ })
        val pusher = WidgetPusher(context, source { counted }, kotlinx.coroutines.GlobalScope, { NotesWidget.takeIf { s -> s.type == it } }) { _, _ -> }
        (context.applicationContext as TestApp).widgetPusher = pusher
        save("a", shop, counted)
        place()
        val register = runBlocking { counted.notes("notes").registerNow("a") }
        asked = 0
        tick("a", 3, "**bread**", true)
        val after = runBlocking { counted.notes("notes").now().single().text }
        assertEquals(shop.replace("- [ ] **bread**", "- [x] **bread**"), after)
        assertEquals(1, asked)
        assertTrue(register != runBlocking { counted.notes("notes").registerNow("a") })
        counted.close()
    }

    @Test
    fun twoTapsOnAnOldFaceDoNotUndoEachOtherAndAChangedLineIsLeft() {
        save("a", shop)
        place()
        notesPusher()
        tick("a", 2, "milk", true)
        tick("a", 2, "milk", true)
        assertEquals(shop.replace("- [ ] milk", "- [x] milk"), texts().single())
        tick("a", 2, "milk", false)
        assertEquals(shop, texts().single())
        // The line moved since the face was drawn.
        save("a", "Shop\n\n- [ ] eggs\n- [ ] milk")
        tick("a", 2, "milk", true)
        assertEquals("Shop\n\n- [ ] eggs\n- [ ] milk", texts().single())
        // A removed note stays removed.
        runBlocking { ws.notes("notes").remove("a") }
        tick("a", 2, "eggs", true)
        assertEquals(emptyList<String>(), texts())
    }

    @Test
    fun theSameNoteIsSentOnceAndNothingChangesByItself() {
        save("a", shop)
        place()
        val pusher = notesPusher()
        runBlocking {
            pusher.flush()
            pusher.flush()
            assertNull(NotesWidget.nextChange(ws, key, now, zone))
        }
        assertEquals(listOf(7), sent.toList())
    }

    @Test
    fun taps() {
        val full = NotesWidget.samples().getValue("full").copy(index = 1)
        val size = DpSize(320.dp, 300.dp)
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: android.content.Context, id: GlanceId) =
                provideContent { WidgetShots.Sample(NotesWidget, full, size.width, size.height) }
        }
        val remote = runBlocking { widget.compose(context, size = size) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val density = activity.resources.displayMetrics.density
        val host = FrameLayout(activity)
        host.addView(
            remote.apply(activity, host),
            FrameLayout.LayoutParams((320 * density).toInt(), (300 * density).toInt()),
        )
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        val application = shadowOf(context as Application)

        fun tap(name: String): List<String?> {
            val view = find(host) { it.isClickable && it.contentDescription?.startsWith(name) == true }
                ?: find(host) { it.contentDescription?.startsWith(name) == true }!!.parent as View
            view.performClick()
            ShadowLooper.idleMainLooper()
            var intent = application.nextStartedActivity
            while (intent != null && intent.action?.startsWith("me.undistracted.app.") != true) {
                @Suppress("DEPRECATION")
                intent = intent.extras?.keySet()?.firstNotNullOfOrNull { intent.extras!!.get(it) as? android.content.Intent }
            }
            checkNotNull(intent) { "no intent for $name" }
            return listOf(intent.action, intent.getStringExtra("feature"), intent.getStringExtra("instance"), intent.getStringExtra("item"))
        }

        val dialog = "me.undistracted.app.DIALOG"
        assertEquals(listOf(dialog, "notes", "notes", "note_1"), tap("Edit note: Launch checklist"))
        assertEquals(listOf(dialog, "notes", "notes", null), tap("New note"))
        for (name in listOf("Previous note", "Next note", "Tick Record the 60 second demo", "Untick Confirm pricing page copy")) {
            assertTrue(name, find(host) { it.contentDescription == name } != null)
        }
        assertTrue(find(host) { (it as? TextView)?.text?.toString() == "2 of 3" } != null)
    }

    private fun find(view: View, wanted: (View) -> Boolean): View? {
        if (view.visibility != View.VISIBLE) return null
        if (wanted(view)) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) find(view.getChildAt(i), wanted)?.let { return it }
        }
        return null
    }
}
