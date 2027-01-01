package me.undistracted.widgets

import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class SmokeTest {
    @Test
    fun hasAContext() {
        assertTrue(testContext().packageName.startsWith("me.undistracted"))
    }
}
