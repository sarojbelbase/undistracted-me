package me.undistracted.model

import me.undistracted.model.pocket.hostFromUrl
import org.junit.Ignore
import org.junit.Assert.assertEquals
import org.junit.Test

class Q2HostileLinkTest {
    /** A browser reads a backslash in a web address as a slash, as `new URL` of the extension does. */
    @Ignore("Q2: major a backslash in a shared link shows the wrong site name")
    @Test
    fun aBackslashDoesNotFakeTheNameOfTheSite() {
        assertEquals("evil.example", hostFromUrl("https://evil.example\\@bank.com/login"))
    }
}
