package me.undistracted.widgets.core

import android.app.AlarmManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Looper
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import me.undistracted.data.store.Workspace
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestApp::class)
class NextChangeTest : CoreTest() {
    private val hour = 3_600_000L
    private var threads = mutableListOf<Boolean>()

    /** Changes as many hours from now as the id of its list says. */
    private val spec = object : WidgetSpec<Listing> by ListSpec {
        override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Listing {
            threads += Looper.myLooper() == Looper.getMainLooper()
            return ListSpec.data(ws, key, now, zone)
        }

        override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long? =
            key.instanceId.substringAfter('_', "").toLongOrNull()?.let { now + it * hour }
    }

    private var changed = 0

    private fun timed(): WidgetPusher =
        WidgetPusher(context, source(), CoroutineScope(Dispatchers.Default), { spec.takeIf { s -> s.type == it } }, wait = 50) { id, _ -> sent += id }
            .also { (context.applicationContext as TestApp).widgetPusher = it }

    private fun alarms() = shadowOf(context.getSystemService(AlarmManager::class.java)).scheduledAlarms

    private fun place(id: Int, hours: Int) = runBlocking {
        instance("tasks_$hours")
        bind(id, "tasks_$hours")
    }

    @Test
    fun threeWidgetsHaveOneAlarmAtTheEarliestTimeThatDoesNotWakeThePhone() = runBlocking {
        place(1, 5)
        place(2, 2)
        place(3, 9)
        timed().flush()
        waitFor { alarms().isNotEmpty() }
        val alarm = alarms().single()
        assertEquals(AlarmManager.RTC, alarm.type)
        assertEquals(now + 2 * hour, alarm.triggerAtMs)
        assertEquals(WidgetTimeReceiver::class.java.name, shadowOf(alarm.operation).savedIntent.component!!.className)
    }

    @Test
    fun removingAWidgetSetsTheAlarmAgainAndTheLastOneTakesIt() = runBlocking {
        place(1, 5)
        place(2, 2)
        val pusher = timed()
        pusher.flush()
        waitFor { alarms().isNotEmpty() }
        pusher.removed(2)
        assertEquals(now + 5 * hour, alarms().single().triggerAtMs)
        pusher.removed(1)
        assertTrue(alarms().isEmpty())
    }

    @Test
    fun aWidgetThatIsPlacedSetsTheAlarm() = runBlocking {
        instance("tasks_3")
        val pusher = timed()
        pusher.open(1, spec)
        assertEquals(now + 3 * hour, alarms().single().triggerAtMs)
    }

    @Test
    fun aClockChangeDrawsWidgetsAndSetsTheAlarmAgain() {
        place(1, 5)
        timed()
        context.sendBroadcast(Intent(context, WidgetTimeReceiver::class.java).setAction(Intent.ACTION_TIMEZONE_CHANGED))
        waitFor {
            shadowOf(Looper.getMainLooper()).idle()
            sent.isNotEmpty() && alarms().isNotEmpty()
        }
        assertEquals(listOf(1), sent.toList())
    }

    @Test
    fun theReceiverIsNotExportedAndHearsTheSystem() {
        val manager = context.packageManager
        val info = manager.getReceiverInfo(ComponentName(context, WidgetTimeReceiver::class.java), 0)
        assertFalse(info.exported)
        for (action in listOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_DATE_CHANGED)) {
            val found = manager.queryBroadcastReceivers(Intent(action).setPackage(context.packageName), PackageManager.MATCH_ALL)
            assertTrue(action, found.any { it.activityInfo.name == WidgetTimeReceiver::class.java.name })
        }
    }

    // The test itself runs on the main thread, as Glance does.
    @Test
    fun widgetDataIsNeverReadOnTheMainThread() = runBlocking {
        assertTrue(Looper.myLooper() == Looper.getMainLooper())
        place(1, 5)
        val pusher = timed()
        pusher.open(1, spec)
        add("Rice", "tasks_5")
        pusher.flush()
        assertTrue(threads.isNotEmpty() && threads.none { it })
    }

    @Test
    fun theAppHearsOfAWidgetPlacedOrRemoved() = runBlocking {
        var heard = 0
        val pusher = timed()
        (context.applicationContext as TestApp).onChanged = { heard++ }
        instance("tasks_1")
        pusher.open(1, spec)
        assertEquals(1, heard)
        // Drawn again, not placed again.
        pusher.open(1, spec)
        assertEquals(1, heard)
        pusher.removed(1)
        assertEquals(2, heard)
    }
}
