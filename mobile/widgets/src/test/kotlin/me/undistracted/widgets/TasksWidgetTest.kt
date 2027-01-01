package me.undistracted.widgets

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.google.GoogleScopes
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.ApiClient
import me.undistracted.data.net.Online
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.tasks.tasks
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.tasks.TASK_DONE
import me.undistracted.widgets.tasks.TASK_ID
import me.undistracted.widgets.tasks.TASK_LOCAL
import me.undistracted.widgets.tasks.TaskLine
import me.undistracted.widgets.tasks.TasksFaceData
import me.undistracted.widgets.tasks.TasksWidget
import me.undistracted.widgets.tasks.TickTask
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
class TasksWidgetTest : CoreTest() {
    private val key = WidgetKey("tasks", "home", "tasks", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    private val at = ms("2027-01-01T12:00:00Z")

    private fun ms(time: String) = Instant.parse(time).toEpochMilli()

    private fun data() = runBlocking { TasksWidget.data(ws, key, at, zone) }
    private fun next() = runBlocking { TasksWidget.nextChange(ws, key, at, zone) }

    private fun task(title: String, due: String? = null): String = runBlocking {
        ws.tasks.add(title, ++now, { "t$now" }, due = due)!!.id
    }

    private fun tick(id: String, done: Boolean) = runBlocking {
        TickTask().perform(context, 7, actionParametersOf(TASK_ID to id, TASK_DONE to done, TASK_LOCAL to true))
    }

    private fun done(id: String) = runBlocking { ws.tasks.now().single { it.id == id }.completed }

    @Test
    fun pictures() = WidgetShots.sheet(TasksWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(TasksWidget)

    @Test
    fun oddStatesAreTidyAtEverySize() {
        val long = "Write to the city office about the broken street light near the school"
        val word = "Pneumonoultramicroscopicsilicovolcanoconiosis"
        fun line(i: Int, title: String, due: String? = "Dec 11") = TaskLine("t$i", title, false, due, due?.let { "overdue" })
        val cases = mapOf(
            "100 tasks" to TasksFaceData(100, open = List(30) { line(it, "Task number $it") }),
            "60 characters" to TasksFaceData(1, open = listOf(line(0, long.take(60)))),
            "one long word" to TasksFaceData(2, open = listOf(line(0, word), line(1, "किराना सामान किन्न बजार जाने", null))),
            "one of each" to TasksFaceData(1, 1, listOf(line(0, "Tea")), listOf(TaskLine("d", long, done = true))),
            "offline" to TasksFaceData(1, open = listOf(line(0, "Tea", null)), offline = true),
        )
        for (scale in listOf(1f, 1.3f, 2f)) {
            WidgetShots.withFontScale(scale) {
                for ((name, data) in cases) {
                    try {
                        WidgetShots.assertTidy { w, h -> WidgetShots.Sample(TasksWidget, data, w, h) }
                    } catch (e: AssertionError) {
                        throw AssertionError("$name at font $scale: ${e.message}", e)
                    }
                }
            }
        }
    }

    @Test
    fun openOnesFirstThenTenDoneOnes() {
        val old = task("old", due = "2026-12-30")
        task("new", due = "2027-01-01")
        repeat(12) { tick2(task("done $it")) }
        val data = data()
        assertEquals(listOf("new", "old"), data.open.map { it.title })
        assertEquals(listOf("today", "overdue"), data.open.map { it.tone })
        assertEquals(old, data.open.last().id)
        assertEquals(2, data.left)
        assertEquals(12, data.finished)
        assertEquals(10, data.done.size)
    }

    private fun tick2(id: String) = runBlocking { ws.tasks.setDone(id, true, ++now) }

    @Test
    fun aHundredTasksSendThirtyAndCountAll() {
        repeat(100) { task("task $it") }
        assertEquals(100, data().left)
        assertEquals(30, data().open.size)
        assertEquals("task 99", data().open.first().title)
    }

    @Test
    fun midnightOnlyWhenADueDayIsShown() {
        val id = task("no day")
        assertNull(next())
        runBlocking { ws.tasks.update(id, TaskPatch(due = "2027-01-03"), ++now) }
        assertEquals(ms("2027-01-02T00:00:00Z"), next())
        tick2(id)
        assertNull(next())
    }

    @Test
    fun aTickChangesTheTaskAndDrawsIt() {
        val id = task("Tea")
        bind(7)
        pusher()
        tick(id, true)
        assertTrue(done(id))
        assertEquals(listOf(7), sent.toList())
        tick(id, false)
        assertTrue(!done(id))
    }

    // The face was not drawn again yet: both taps ask for the same.
    @Test
    fun twoTapsOnTheSameFaceDoNotTurnItBack() {
        val id = task("Tea")
        bind(7)
        pusher()
        runBlocking {
            List(2) {
                async {
                    TickTask().perform(context, 7, actionParametersOf(TASK_ID to id, TASK_DONE to true, TASK_LOCAL to true))
                }
            }.awaitAll()
        }
        assertTrue(done(id))
    }

    @Test
    fun twoQuickTapsEndAsTheLastOne() {
        val id = task("Tea")
        bind(7)
        pusher()
        tick(id, true)
        tick(id, false)
        assertTrue(!done(id))
    }

    // Google's tasks come from the cache, and a tick it cannot take is undone.
    @Test
    fun googleTasksFollowTheLocalOnesAndOfflineTicksAreUndone() {
        val tokens = object : GoogleTokens {
            private val ok = TokenState.Ok("t", setOf(GoogleScopes.TASKS))
            override suspend fun token(profileId: String, renew: Boolean): TokenState = ok
            override suspend fun signIn(): TokenState = ok
            override suspend fun ask(profileId: String, scope: String): TokenState = ok
            override suspend fun fromScreen(data: Intent?): TokenState = ok
        }
        val offline = object : Online {
            override fun isOnline() = false
        }
        TasksData.connect({ ApiClient(offline, "1.0") }, { tokens }, { now })
        runBlocking {
            ws.cache.put("google_tasks", """[{"id":"g1","title":"From Google","completed":false,"listId":"L"}]""", now)
        }
        task("Mine")
        bind(7)
        pusher()
        assertEquals(listOf("Mine" to true, "From Google" to false), data().open.map { it.title to it.local })
        runBlocking {
            TickTask().perform(context, 7, actionParametersOf(TASK_ID to "g1", TASK_DONE to true, TASK_LOCAL to false))
        }
        ShadowLooper.idleMainLooper()
        assertEquals(2, data().left)
        assertTrue(!data().open.last().done)
    }

    @Test
    fun aPhoneThatHidesTextIsSentNone() {
        task("Secret plan", due = "2027-01-01")
        val hidden = runBlocking {
            TasksWidget.data(ws, key.copy(local = JsonObject(mapOf("hide" to JsonPrimitive(true)))), at, zone)
        }
        val sent = Json.encodeToString(TasksFaceData.serializer(), hidden)
        assertTrue(sent, "Secret" !in sent)
        assertTrue(hidden.hidden && hidden.left == 1 && TasksWidget.hideLabel != null)
        for (scale in listOf(1f, 2f)) {
            WidgetShots.withFontScale(scale) {
                WidgetShots.assertTidy { w, h -> WidgetShots.Sample(TasksWidget, hidden, w, h) }
            }
        }
    }

    // A list that is still stored after the account is gone.
    @Test
    fun withoutAnAccountTheStoredGoogleTasksAreNotDrawn() {
        var account = true
        val offline = object : Online {
            override fun isOnline() = false
        }
        val tokens = object : GoogleTokens {
            override suspend fun token(profileId: String, renew: Boolean): TokenState = TokenState.SignedOut
            override suspend fun signIn(): TokenState = TokenState.SignedOut
            override suspend fun ask(profileId: String, scope: String): TokenState = TokenState.SignedOut
            override suspend fun fromScreen(data: Intent?): TokenState = TokenState.SignedOut
        }
        TasksData.connect({ ApiClient(offline, "1.0") }, { tokens }, { now }) { account }
        runBlocking {
            ws.cache.put("google_tasks", """[{"id":"g1","title":"From Google","completed":false,"listId":"L"}]""", now)
        }
        assertEquals(listOf("From Google"), data().open.map { it.title })
        account = false
        assertEquals(emptyList<String>(), data().open.map { it.title })
        assertEquals(0, data().left)
    }

    // The header opens the list, the button and a title open the dialog, a check ticks.
    @Test
    fun taps() {
        val full = TasksWidget.samples().getValue("full")
        val size = DpSize(320.dp, 300.dp)
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: android.content.Context, id: GlanceId) =
                provideContent { WidgetShots.Sample(TasksWidget, full, size.width, size.height) }
        }
        val remote = runBlocking { widget.compose(context, size = size) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val density = activity.resources.displayMetrics.density
        val host = FrameLayout(activity)
        host.addView(remote.apply(activity, host), FrameLayout.LayoutParams((320 * density).toInt(), (300 * density).toInt()))
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        val application = shadowOf(context as Application)

        fun tap(name: String): List<String?> {
            val view = find(host) { it.isClickable && it.contentDescription?.startsWith(name) == true }
                ?: find(host) { it.contentDescription?.startsWith(name) == true }!!.parent as View
            view.performClick()
            ShadowLooper.idleMainLooper()
            // The click goes through Glance's trampoline to the intent of the action.
            var intent = application.nextStartedActivity
            while (intent != null && intent.action?.startsWith("me.undistracted.app.") != true) {
                @Suppress("DEPRECATION")
                intent = intent.extras?.keySet()?.firstNotNullOfOrNull { intent.extras!!.get(it) as? Intent }
            }
            checkNotNull(intent) { "no intent for $name" }
            return listOf(intent.action, intent.getStringExtra("feature"), intent.getStringExtra("item"))
        }

        val dialog = "me.undistracted.app.DIALOG"
        assertEquals(listOf("me.undistracted.app.OPEN", "tasks", null), tap("9 tasks left"))
        assertEquals(listOf(dialog, "tasks", null), tap("Add task"))
        assertEquals(listOf(dialog, "tasks", "task_0"), tap("Send the invoice"))
        assertTrue(find(host) { it.contentDescription == "Mark “Send the invoice” as done" } != null)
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
