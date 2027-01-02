package me.undistracted.widgets.core

import android.content.Intent
import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.widget.FrameLayout
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.size
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.store.Workspace
import me.undistracted.widgets.WidgetRegistry
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Rule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper
import org.robolectric.shadows.ShadowPendingIntent

class AddRow : UmAction() {
    override suspend fun act(context: Context, ws: Workspace, key: WidgetKey, parameters: ActionParameters) {
        ws.edits.edit {
            put("x/${key.instanceId}/tapped", JsonObject(mapOf("text" to kotlinx.serialization.json.JsonPrimitive("Tapped"))))
        }
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestApp::class)
class AppPartsTest : CoreTest() {

    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun anActionWritesAndDrawsBeforeItReturns() = runBlocking {
        bind(1)
        val pusher = pusher()
        pusher.flush()
        sent.clear()
        AddRow().perform(context, 1, actionParametersOf())
        assertEquals(listOf(1), sent.toList())
        assertTrue("x/tasks/tapped" in ws.regs.tableNow("x/"))
    }

    @Test
    fun anActionOnARemovedListWritesNothing() = runBlocking {
        instance("tasks")
        ws.edits.edit { remove("w/tasks") }
        bind(1)
        pusher()
        AddRow().perform(context, 1, actionParametersOf())
        assertTrue(ws.regs.tableNow("x/").isEmpty())
    }

    @Test
    fun everyTapIsAnImmutablePendingIntent() {
        val key = WidgetKey("tasks", "home", "tasks", JsonObject(emptyMap()))
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
                val it = LocalContext.current
                Column {
                    listOf(
                        WidgetActions.run<AddRow>(),
                        WidgetActions.dialog(it, "tasks", key),
                        WidgetActions.open(it, "tasks", key, "one"),
                        WidgetActions.configure(it, 1),
                    ).forEach { action -> Box(GlanceModifier.size(48.dp).clickable(action)) {} }
                }
            }
        }
        val remote = runBlocking { widget.compose(context, size = DpSize(200.dp, 300.dp)) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        activity.setContentView(remote.apply(activity, FrameLayout(activity)))
        ShadowLooper.idleMainLooper()
        val field = ShadowPendingIntent::class.java.getDeclaredField("createdIntents").apply { isAccessible = true }
        val intents = (field.get(null) as List<*>).filterIsInstance<PendingIntent>()
        assertTrue("${intents.size}", intents.size >= 4)
        for (intent in intents) assertTrue(shadowOf(intent).savedIntent.toString(), intent.isImmutable)
    }

    @Test
    fun theDialogIntentStaysInTheApp() {
        val key = WidgetKey("tasks", "p1", "tasks_1_abcd", JsonObject(emptyMap()))
        val intent = WidgetActions.intent(context, "me.undistracted.app.DIALOG", "tasks", key, "one")
        assertEquals(context.packageName, intent.`package`)
        assertEquals(
            listOf("tasks", "p1", "tasks_1_abcd", "one"),
            listOf("feature", "profile", "instance", "item").map(intent::getStringExtra),
        )
        // A second tap keeps what is open and what was typed into it.
        assertEquals(
            Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP,
            intent.flags,
        )
    }

    @Test
    fun thereIsAReceiverForEachTypeAndEachFollowsItsBool() {
        assertEquals(21, WidgetRegistry.all.map { it.spec.type }.toSet().size)
        assertEquals(21, WidgetRegistry.all.map { it.widget.javaClass }.toSet().size)
        for (slot in WidgetRegistry.all) {
            val name = ComponentName(context.packageName, slot.receiver.name)
            val info = context.packageManager.getReceiverInfo(
                name, PackageManager.GET_META_DATA or PackageManager.MATCH_DISABLED_COMPONENTS,
            )
            assertTrue(name.className, !info.exported)
            // A feature turns its own bool on, and only that enables its receiver.
            val on = context.resources.getIdentifier(
                "widget_${slot.spec.type.lowercase()}_on", "bool", context.packageName,
            )
            assertEquals(name.className, context.resources.getBoolean(on), info.enabled)
            val xml = context.resources.getXml(info.metaData.getInt("android.appwidget.provider"))
            while (xml.next() != org.xmlpull.v1.XmlPullParser.START_TAG) Unit
            val attributes = (0 until xml.attributeCount).associate { xml.getAttributeName(it) to xml.getAttributeValue(it) }
            assertEquals("0", attributes["updatePeriodMillis"])
            assertTrue(attributes.getValue("minResizeWidth").startsWith("48"))
            assertTrue(attributes.keys.none { it.startsWith("maxResize") })
        }
    }

    /** As the launcher opens it when a widget is placed. */
    private fun config(appWidgetId: Int, receiver: String = "tasks.TasksReceiver"): org.robolectric.android.controller.ActivityController<ConfigActivity> {
        val manager = AppWidgetManager.getInstance(context)
        val info = AppWidgetProviderInfo().apply {
            provider = ComponentName(context.packageName, "me.undistracted.widgets.$receiver")
        }
        shadowOf(manager).addBoundWidget(appWidgetId, info)
        val intent = WidgetActions.configureIntent(context, appWidgetId)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE)
        return Robolectric.buildActivity(ConfigActivity::class.java, intent).setup()
    }

    @Test
    @Config(sdk = [30])
    fun beforeAndroid12SetupClosesItselfWhenThereIsNothingToChoose() {
        pusher()
        // A type with nothing to choose and nothing to hide.
        val activity = config(7, "dailys.DailysReceiver").get()
        waitFor { ShadowLooper.idleMainLooper(); activity.isFinishing }
        assertEquals(Activity.RESULT_OK, shadowOf(activity).resultCode)
        assertEquals("dailys", bindings.get(7)!!.instanceId)
        assertEquals("{}", bindings.get(7)!!.local)
    }

    private fun shown(activity: ConfigActivity) {
        waitFor { ShadowLooper.idleMainLooper(); activity.findViewById<android.view.ViewGroup>(android.R.id.content).childCount > 0 }
        compose.waitUntil(10_000) { compose.onAllNodesWithText("Add").fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun setupStaysAndBackWritesNoBinding() {
        runBlocking { instance("tasks"); instance("tasks_1_abcd") }
        pusher()
        val controller = config(7)
        val activity = controller.get()
        shown(activity)
        assertTrue(!activity.isFinishing)
        compose.runOnUiThread { activity.onBackPressedDispatcher.onBackPressed() }
        ShadowLooper.idleMainLooper()
        assertTrue(activity.isFinishing)
        assertEquals(Activity.RESULT_CANCELED, shadowOf(activity).resultCode)
        assertEquals(null, bindings.get(7))
    }

    @Test
    fun addBindsAndADoubleTapBindsOnce() {
        pusher()
        var changed = 0
        (context as TestApp).onChanged = { changed++ }
        val activity = config(7, "dailys.DailysReceiver").get()
        shown(activity)
        assertEquals(null, bindings.get(7))
        val tap = compose.onNodeWithText("Add").fetchSemanticsNode().config[SemanticsActions.OnClick].action!!
        compose.runOnUiThread { tap(); tap() }
        waitFor { ShadowLooper.idleMainLooper(); activity.isFinishing }
        assertEquals(Activity.RESULT_OK, shadowOf(activity).resultCode)
        assertEquals("dailys", bindings.get(7)!!.instanceId)
        assertEquals(1, changed)
    }

    @Test
    fun openedByATapItNeverClosesByItselfAndSaysDone() {
        pusher()
        val manager = AppWidgetManager.getInstance(context)
        val info = AppWidgetProviderInfo().apply {
            provider = ComponentName(context.packageName, "me.undistracted.widgets.dailys.DailysReceiver")
        }
        shadowOf(manager).addBoundWidget(8, info)
        bindings.put(me.undistracted.data.store.BindingRow(8, "dailys", "home", "dailys", AUTO.toString()))
        val activity = Robolectric.buildActivity(ConfigActivity::class.java, WidgetActions.configureIntent(context, 8)).setup().get()
        compose.waitUntil(10_000) { compose.onAllNodesWithText("Done").fetchSemanticsNodes().isNotEmpty() }
        assertTrue(!activity.isFinishing)
        compose.onNodeWithText("Done").performClick()
        waitFor { ShadowLooper.idleMainLooper(); activity.isFinishing }
        assertEquals(Activity.RESULT_OK, shadowOf(activity).resultCode)
    }

    @Test
    fun setupIgnoresAWidgetThatIsNotOurs() {
        pusher()
        val activity = Robolectric.buildActivity(ConfigActivity::class.java, WidgetActions.configureIntent(context, 99)).setup().get()
        assertTrue(activity.isFinishing)
        assertEquals(Activity.RESULT_CANCELED, shadowOf(activity).resultCode)
    }
}
