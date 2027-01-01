package me.undistracted.widgets.core

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class BindingsTest : CoreTest() {

    @Test
    fun noneBindsTheTypeAndWritesNothing() = runBlocking {
        assertEquals("tasks", Bindings.choose(ws, "tasks"))
        assertTrue(Bindings.present(ws, "tasks", "tasks"))
        assertTrue(ws.regs.tableNow("w/").isEmpty())
    }

    @Test
    fun oneBindsIt() = runBlocking {
        instance("tasks_1_abcd")
        instance("notes", "notes")
        assertEquals("tasks_1_abcd", Bindings.choose(ws, "tasks"))
    }

    @Test
    fun severalAsk() = runBlocking {
        instance("tasks")
        instance("tasks_1_abcd")
        assertNull(Bindings.choose(ws, "tasks"))
        assertEquals(setOf("tasks", "tasks_1_abcd"), Bindings.instances(ws, "tasks").toSet())
    }

    @Test
    fun newListAlsoWritesTheFirstListOnce() = runBlocking {
        val id = Bindings.newList(ws, "tasks", 1_800_000_000_000L) { "ab12" }
        assertEquals("tasks_1800000000000_ab12", id)
        assertEquals(setOf("tasks", id), Bindings.instances(ws, "tasks").toSet())
        assertTrue(Bindings.present(ws, "tasks", id))
        Bindings.newList(ws, "tasks", 1_800_000_000_001L) { "cd34" }
        assertEquals(3, ws.regs.tableNow("w/").size)
    }

    @Test
    fun aRemovedListIsNotBoundAgain() = runBlocking {
        instance("tasks")
        ws.edits.edit { remove("w/tasks") }
        assertFalse(Bindings.present(ws, "tasks", "tasks"))
        assertNull(Bindings.choose(ws, "tasks"))
        // One that is long forgotten is gone too.
        assertFalse(Bindings.present(ws, "tasks", "tasks_1_abcd"))
    }
}
