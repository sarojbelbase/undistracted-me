package me.undistracted.widgets.core

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Intent
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import me.undistracted.widgets.clock.ClockReceiver
import me.undistracted.widgets.tasks.TasksReceiver
import me.undistracted.widgets.weather.WeatherReceiver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestApp::class)
class WidgetPinsTest : CoreTest() {
    private val manager get() = AppWidgetManager.getInstance(context)

    @Before
    fun host() {
        WidgetPins.seen()
        pusher()
    }

    private fun onHome(id: Int, receiver: Class<*> = TasksReceiver::class.java) = shadowOf(manager)
        .addBoundWidget(id, AppWidgetProviderInfo().apply { provider = ComponentName(context, receiver) })

    private fun placed() = runBlocking { WidgetPins.placed(context).first() }

    private fun answer(id: Int, type: String = "tasks", instance: String? = "tasks") = runBlocking {
        val intent = Intent()
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            .putExtra("type", type)
            .putExtra("profile", "home")
            .putExtra("local", "{}")
        if (instance != null) intent.putExtra("instance", instance)
        WidgetPins.accept(context, intent)
    }

    @Test
    fun countsNoneOneAndThree() {
        assertEquals(0, placed().size)
        onHome(1)
        bind(1)
        assertEquals(listOf(Placed(1, "tasks", "home", "tasks")), placed())
        onHome(2)
        onHome(3)
        bind(2)
        bind(3)
        assertEquals(3, placed().size)
    }

    @Test
    fun anIdWithoutABindingIsNotCounted() {
        onHome(1)
        onHome(2)
        bind(1)
        // A binding of another type does not make an id count either.
        bind(3)
        onHome(3, ClockReceiver::class.java)
        assertEquals(listOf(1), placed().map { it.appWidgetId })
    }

    @Test
    fun aRemovedWidgetIsGoneAtTheNextRead() {
        onHome(1)
        bind(1)
        assertEquals(1, placed().size)
        bindings.delete(1)
        WidgetPins.refresh()
        assertEquals(0, placed().size)
    }

    @Test
    fun aRefusingLauncherIsNotAsked() = runBlocking {
        shadowOf(manager).setRequestPinAppWidgetSupported(false)
        assertFalse(WidgetPins.canPin(context))
        assertFalse(WidgetPins.pin(context, "tasks"))
    }

    @Test
    fun onlyABuiltTypeIsAskedFor() = runBlocking {
        shadowOf(manager).setRequestPinAppWidgetSupported(true)
        assertTrue(WidgetPins.canPin(context))
        assertTrue(WidgetPins.pin(context, "tasks"))
        assertFalse(WidgetPins.pin(context, "weather"))
        assertFalse(WidgetPins.pin(context, "no such type"))
    }

    @Test
    fun theAnswerIsMutableAndNamesItsReceiver() {
        val callback = WidgetPins.callback(context, "tasks", "home", "tasks")
        val shadow = shadowOf(callback)
        assertTrue(shadow.flags and PendingIntent.FLAG_MUTABLE != 0)
        assertEquals(ComponentName(context, PinnedReceiver::class.java), shadow.savedIntent.component)
        assertEquals("tasks", shadow.savedIntent.getStringExtra("instance"))
        assertNotEquals(callback, WidgetPins.callback(context, "clock", "home", "clock"))
        val info = context.packageManager.getReceiverInfo(ComponentName(context, PinnedReceiver::class.java), 0)
        assertFalse(info.exported)
    }

    @Test
    fun aForeignIdOrAWrongTypeBindsNothing() {
        onHome(2, ClockReceiver::class.java)
        onHome(3, WeatherReceiver::class.java)
        answer(1)
        answer(2)
        answer(3, type = "no such type")
        answer(2, type = "clock", instance = "not_there")
        assertTrue(bindings.all().isEmpty())
        assertNull(WidgetPins.pinned.value)
    }

    @Test
    fun aGoodAnswerBindsTheChosenInstance() = runBlocking {
        instance("tasks")
        instance("tasks_2")
        onHome(4)
        answer(4, instance = "tasks_2")
        assertEquals("tasks_2", bindings.get(4)?.instanceId)
        assertEquals("{}", bindings.get(4)?.local)
        assertEquals(Placed(4, "tasks", "home", "tasks_2"), WidgetPins.pinned.value)
        WidgetPins.seen()
        assertNull(WidgetPins.pinned.value)
    }

    @Test
    fun withSeveralListsTheAnswerOnlySaysItWasPlaced() {
        onHome(5)
        answer(5, instance = null)
        assertTrue(bindings.all().isEmpty())
        assertEquals(Placed(5, "tasks", "home", ""), WidgetPins.pinned.value)
    }
}
