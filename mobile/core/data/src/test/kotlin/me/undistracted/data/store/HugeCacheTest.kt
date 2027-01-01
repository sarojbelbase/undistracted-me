package me.undistracted.data.store

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/** A fetched body over 2 MB does not fit the window Android reads a database through. */
class HugeCacheTest : StoreTestBase() {
    // 1.2 million letters, 3 bytes each.
    private val huge = "नेपाली 😀 पात्रो\n".repeat(80_000)

    @Test
    fun `a huge cache row is read and watched`() = runTest {
        val cache = open().cache
        cache.put("events", huge, 5)
        assertEquals(Cached(5, huge), cache.get("events"))
        assertEquals(Cached(5, huge), cache.watch("events").first())
        cache.put("events", "", 6)
        assertEquals(Cached(6, ""), cache.get("events"))
    }
}
