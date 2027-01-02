package me.undistracted.widgets.core

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import me.undistracted.data.Refresher
import me.undistracted.data.work.Background
import me.undistracted.data.work.refresh
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestApp::class)
class PusherTest : CoreTest() {

    private fun Drawn.listing() = (state as DrawnState.Data).data as Listing

    @Test
    fun theSameDataTwiceIsSentOnce() = runBlocking {
        bind(1)
        add("Rice")
        val pusher = pusher()
        pusher.flush()
        pusher.flush()
        assertEquals(listOf(1), sent.toList())
        add("Milk")
        pusher.flush()
        assertEquals(listOf(1, 1), sent.toList())
    }

    @Test
    fun flushDoesNotWaitForThePreviewsOrTheAlarm() = runBlocking {
        bind(1)
        val held = CompletableDeferred<Unit>()
        var armed = false
        val pusher = WidgetPusher(
            context, source(), CoroutineScope(Dispatchers.Default), { ListSpec.takeIf { s -> s.type == it } },
            alarm = { armed = true }, previews = { held.await() },
        ) { id, _ -> sent += id }
        withTimeout(5_000) { pusher.flush() }
        assertEquals(listOf(1), sent.toList())
        waitFor { armed }
        held.complete(Unit)
        Unit
    }

    @Test
    fun oneSlowWidgetDoesNotHoldTheOthersAndTheTappedOneGoesFirst() = runBlocking {
        instance("tasks")
        instance("tasks_1_abcd")
        bind(1)
        bind(2, "tasks_1_abcd")
        bind(3)
        val held = CompletableDeferred<Unit>()
        val pusher = WidgetPusher(
            context, source(), CoroutineScope(Dispatchers.Default), { ListSpec.takeIf { s -> s.type == it } },
            alarm = {}, previews = {},
        ) { id, _ ->
            if (id == 1) held.await()
            sent += id
        }
        val flushed = launch(Dispatchers.Default) { pusher.flush(first = 3) }
        // Widget 1 shows what the tapped 3 shows, so both are drawn before 2.
        waitFor { sent.toList() == listOf(3) }
        held.complete(Unit)
        flushed.join()
        assertEquals(listOf(3, 1, 2), sent.toList())
    }

    @Test
    fun anEditIsSentByItself() = runBlocking {
        bind(1)
        val pusher = pusher()
        pusher.start()
        waitFor { sent.size == 1 }
        add("Rice")
        waitFor { sent.size == 2 }
        // Another list's record changes nothing here.
        add("Nails", "tasks_1_abcd")
        Thread.sleep(300)
        assertEquals(2, sent.size)
    }

    @Test
    fun aWorkerHasDrawnBeforeItReturns() = runBlocking {
        bind(1)
        val pusher = pusher()
        pusher.flush()
        sent.clear()
        val refresher = object : Refresher {
            override val key = "tasks"
            override suspend fun isDue(now: Long) = true
            override suspend fun refresh() = add("From the job")
        }
        Background(
            sync = { null }, shown = { emptyList() }, unsent = { emptyList() },
            refreshers = { listOf(refresher) }, now = { now }, flush = pusher::flush,
        ).refresh()
        assertEquals(listOf(1), sent.toList())
    }

    @Test
    fun aRemovedListSaysSoAndComesBack() = runBlocking {
        instance("tasks_1_abcd")
        add("Rice", "tasks_1_abcd")
        bind(1, "tasks_1_abcd")
        val pusher = pusher()
        assertEquals(listOf("Rice"), pusher.open(1, ListSpec).value.listing().rows)

        // As a round writes what the computer removed.
        ws.edits.edit { remove("w/tasks_1_abcd") }
        val before = registers()
        assertEquals(DrawnState.Gone, pusher.open(1, ListSpec).value.state)
        pusher.flush()
        assertEquals(before, registers())
        assertEquals("tasks_1_abcd", bindings.get(1)!!.instanceId)

        instance("tasks_1_abcd")
        assertEquals(listOf("Rice"), pusher.open(1, ListSpec).value.listing().rows)
    }

    @Test
    fun aWidgetWithoutABindingTakesTheOnlyListOrAsks() = runBlocking {
        val pusher = pusher()
        assertTrue(pusher.open(1, ListSpec).value.state is DrawnState.Data)
        assertEquals("tasks", bindings.get(1)!!.instanceId)
        instance("tasks")
        instance("tasks_1_abcd")
        assertEquals(DrawnState.Setup, pusher.open(2, ListSpec).value.state)
        assertEquals(null, bindings.get(2))
    }

    @Test
    fun removingAWidgetDeletesOnlyItsBinding() = runBlocking {
        instance("tasks")
        add("Rice")
        bind(1)
        bind(2)
        val pusher = pusher()
        pusher.flush()
        val before = registers()
        pusher.removed(1)
        assertEquals(listOf(2), bindings.all().map { it.appWidgetId })
        assertEquals(before, registers())
    }

    @Test
    fun afterTheProcessDiedTheFaceComesFromTheDatabase() = runBlocking {
        add("Rice")
        bind(1)
        pusher().flush()
        settled()
        ws.close()
        val again = open()
        val pusher = pusher(source { again })
        assertEquals(listOf("Rice"), pusher.open(1, ListSpec).value.listing().rows)
        // What was sent is remembered, so nothing is sent again.
        pusher.flush()
        assertEquals(listOf(1), sent.toList())
    }

    @Test
    fun aHugeListIsCut() = runBlocking {
        ws.edits.edit {
            for (i in 0 until 500) {
                put("x/tasks/$i", kotlinx.serialization.json.JsonObject(mapOf("text" to kotlinx.serialization.json.JsonPrimitive("word ".repeat(4000)))))
            }
        }
        bind(1)
        val listing = pusher().open(1, ListSpec).value.listing()
        assertTrue(listing.rows.size in 30..60)
        assertTrue(listing.rows.all { it.length <= WIDGET_TEXT })
    }

    @Test
    fun theLookOfTheProfileIsDrawn() = runBlocking {
        bind(1)
        val pusher = pusher()
        pusher.flush()
        ws.settings.setApp("cardStyle", kotlinx.serialization.json.JsonPrimitive("retro"))
        ws.settings.setWidget("tasks", "retroColor", kotlinx.serialization.json.JsonPrimitive("teal"))
        pusher.flush()
        assertEquals(2, sent.size)
        val drawn = pusher.open(1, ListSpec).value
        assertEquals("retro", drawn.look.cardStyle)
        assertEquals("teal", drawn.retroColor)
        // "auto" is resolved by the sun before it reaches the face.
        ws.settings.setApp("mode", kotlinx.serialization.json.JsonPrimitive("auto"))
        assertTrue(pusher.open(1, ListSpec).value.look.mode in listOf("light", "dark"))
        assertTrue(pusher.nextChange()!! > now)
    }
}
