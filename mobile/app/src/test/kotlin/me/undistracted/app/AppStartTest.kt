package me.undistracted.app

import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.WorkManager
import kotlinx.coroutines.runBlocking
import me.undistracted.data.work.WorkHost
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** The real `Application` on a phone with no Google setup and no Play services. */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class AppStartTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    private fun open() {
        compose.onNode(hasText("Settings") and isSelectable()).performClick()
        compose.onNodeWithText("Accounts & data").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Only on this device"), 10_000)
    }

    private fun connect() = compose.onNode(hasContentDescription("Connect Google")).performClick()

    @Test
    fun startsWithItsJobAndSaysWhySignInCanNotWork() {
        val app = testContext() as App
        testContext().online()
        open()
        connect()
        compose.waitUntilAtLeastOneExists(hasText("Google Play services", substring = true), 10_000)
        compose.onNodeWithText("Only on this device").assertExists()

        val jobs = { WorkManager.getInstance(app).getWorkInfosForUniqueWork("um-refresh").get() }
        compose.waitUntil(10_000) { jobs().isNotEmpty() }
        assertEquals(1, jobs().size)

        val work = (app as WorkHost).background
        runBlocking {
            assertTrue(work.shown().isEmpty())
            assertTrue(work.unsent().isEmpty())
            assertTrue(work.refreshers().isEmpty())
        }

        compose.activityRule.scenario.recreate()
        compose.waitUntilAtLeastOneExists(hasText("Accounts & data"), 10_000)
    }

    @Test
    fun saysThereIsNoInternet() {
        open()
        connect()
        compose.waitUntilAtLeastOneExists(hasText("No internet right now", substring = true), 10_000)
    }
}
