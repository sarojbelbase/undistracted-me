package me.undistracted.widgets.core

import android.app.Application
import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.layout.Column
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.test.core.app.ApplicationProvider
import java.time.ZoneId
import java.util.concurrent.CopyOnWriteArrayList
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.job
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.BindingDao
import me.undistracted.data.store.BindingRow
import me.undistracted.data.store.DeviceId
import me.undistracted.data.store.Workspace
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.sync.Paths
import org.junit.After

@Serializable
data class Listing(val title: String, val rows: List<String>)

/** A widget as a feature task would write it, over the records `x/<instance>/`. */
object ListSpec : WidgetSpec<Listing> {
    override val type = "tasks"
    override val serializer = Listing.serializer()

    private fun at(key: WidgetKey) = "x/" + Paths.encode(key.instanceId) + "/"

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId) = Listing(
        "Groceries",
        ws.regs.tableNow(at(key)).toSortedMap().values.mapNotNull { (it.value as? JsonObject)?.get("text") }
            .map { (it as JsonPrimitive).content },
    )

    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = ws.regs.table(at(key)).map {}
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? = null

    override fun samples() = linkedMapOf(
        "full" to Listing("Groceries", listOf("Rice", "Milk and curd", "तरकारी किन्ने", "Coffee beans", "Soap", "Eggs", "Oil")),
        "empty" to Listing("Groceries", emptyList()),
    )

    @Composable
    override fun Face(data: Listing, box: FaceBox, theme: WidgetTheme) {
        if (data.rows.isEmpty()) {
            States.Empty(box, theme, UmIcons.ListCheck, "Nothing here yet", "Add the first thing to do.", "Add", null)
            return
        }
        WidgetCard(theme, box) {
            val title = box.fit(data.title, box.innerWidth, Steps.heading, 700)
            val row = box.line(Steps.small.first())
            var free = box.innerHeight
            Column {
                if (title != null && box.line(title) <= free) {
                    free -= box.line(title)
                    Text(data.title, style = TextStyle(color = theme.color(Token.Ink1), fontSize = title, fontWeight = FontWeight.Bold), maxLines = 1)
                }
                // Whole rows only, and only those that fit on one line.
                val fitting = data.rows.filter { box.fit(it, box.innerWidth, Steps.small, 400) != null }
                if (data.rows.size > 30) {
                    LazyColumn { items(data.rows) { Text(it, style = TextStyle(color = theme.color(Token.Ink2))) } }
                } else {
                    for (text in fitting.take(box.rows(row, free))) {
                        val size = box.fit(text, box.innerWidth, Steps.small, 400)!!
                        Text(text, style = TextStyle(color = theme.color(Token.Ink2), fontSize = size), maxLines = 1)
                    }
                }
            }
        }
    }
}

/** 500 rows of 20,000 characters. */
val huge = Listing("word ".repeat(4000), List(500) { "$it " + "long text ".repeat(2000) })

class FakeBindings : BindingDao {
    val rows = LinkedHashMap<Int, BindingRow>()
    override fun all() = synchronized(rows) { rows.values.toList() }
    override fun get(appWidgetId: Int) = synchronized(rows) { rows[appWidgetId] }
    override fun put(row: BindingRow) { synchronized(rows) { rows[row.appWidgetId] = row } }
    override fun delete(appWidgetId: Int) { synchronized(rows) { rows.remove(appWidgetId) } }
}

/** The app as the widgets see it: one profile on a real database. */
class TestApp : Application(), WidgetHost {
    override lateinit var widgetPusher: WidgetPusher
    var onChanged: () -> Unit = {}
    override suspend fun widgetsChanged() = onChanged()
}

abstract class CoreTest {
    val context: Context = ApplicationProvider.getApplicationContext()
    var now = 1_800_000_000_000L
    val bindings = FakeBindings()
    val sent = CopyOnWriteArrayList<Int>()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val opened = mutableListOf<Workspace>()

    fun open(): Workspace = Workspace.open(context, "home", DeviceId(context) { "aaaaaaaaaaaa" }, { now }, {}, {})
        .also(opened::add)

    val ws: Workspace by lazy { open() }

    fun source(workspace: () -> Workspace = { ws }) = object : WidgetSource {
        override fun bindings() = this@CoreTest.bindings
        override suspend fun profile() = "home"
        override suspend fun workspace(profileId: String) = workspace().takeIf { profileId == "home" }
        override fun now() = now
        override fun zone(): ZoneId = ZoneId.of("Asia/Kathmandu")
    }

    fun pusher(source: WidgetSource = source()): WidgetPusher =
        WidgetPusher(context, source, scope, { ListSpec.takeIf { s -> s.type == it } }, wait = 50) { id, _ -> sent += id }
            .also { (context.applicationContext as? TestApp)?.widgetPusher = it }

    fun bind(id: Int, instance: String = "tasks") =
        bindings.put(BindingRow(id, "tasks", "home", instance, "{}"))

    suspend fun add(text: String, instance: String = "tasks") = ws.edits.edit {
        put("x/$instance/${Paths.encode(text)}", JsonObject(mapOf("text" to JsonPrimitive(text))))
    }

    suspend fun instance(id: String, type: String = "tasks") = ws.edits.edit {
        put(Paths.of("w", id), JsonObject(mapOf("id" to JsonPrimitive(id), "type" to JsonPrimitive(type))))
    }

    suspend fun registers(): Map<String, String> =
        listOf("w/", "ws/", "x/", "s/").flatMap { ws.regs.tableNow(it).entries }.associate { it.key to it.value.raw.toString() }

    /** What a flush left running, before a test takes the database away. Not for a pusher that watches. */
    suspend fun settled() = scope.coroutineContext.job.children.toList().joinAll()

    fun waitFor(what: () -> Boolean) = runBlocking {
        val end = System.currentTimeMillis() + 10_000
        while (!what() && System.currentTimeMillis() < end) kotlinx.coroutines.delay(20)
        check(what()) { "nothing happened in 10 s" }
    }

    @After
    fun close() {
        scope.cancel()
        opened.forEach(Workspace::close)
    }
}
