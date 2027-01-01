package me.undistracted.app.share

import android.content.Intent
import android.content.pm.PackageManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class ShareStubTest {
    private val context = testContext()

    private fun shared(action: String) = Intent(action).setType("text/plain").setPackage(context.packageName)
        .putExtra(Intent.EXTRA_TEXT, "https://example.com")
        .putExtra(Intent.EXTRA_PROCESS_TEXT, "words")

    @Test
    fun itIsNotOfferedUntilItCanSave() {
        listOf(Intent.ACTION_SEND, Intent.ACTION_PROCESS_TEXT).forEach {
            assertNull(context.packageManager.resolveActivity(shared(it), PackageManager.MATCH_DEFAULT_ONLY))
        }
    }

    @Test
    fun itClosesAndStartsNothing() {
        val activity = Robolectric.buildActivity(ShareActivity::class.java, shared(Intent.ACTION_SEND)).setup().get()
        assertTrue(activity.isFinishing)
        assertNull(shadowOf(activity).nextStartedActivity)
    }
}
