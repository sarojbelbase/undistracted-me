package me.undistracted.model

import me.undistracted.model.pocket.hostFromUrl
import org.junit.Assert.assertEquals
import org.junit.Test

class Q2HostileLinkTest {
    /** A browser reads a backslash in a web address as a slash, as `new URL` of the extension does. */
    @Test
    fun aBackslashDoesNotFakeTheNameOfTheSite() {
        assertEquals("evil.example", hostFromUrl("https://evil.example\\@bank.com/login"))
    }
}
