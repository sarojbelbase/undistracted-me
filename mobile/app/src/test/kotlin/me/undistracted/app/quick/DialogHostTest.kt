package me.undistracted.app.quick

import android.content.ComponentName
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Parcel
import androidx.activity.ComponentDialog
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import me.undistracted.app.graph
import me.undistracted.data.profile.Account
import me.undistracted.design.testing.testContext
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowDialog

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class DialogHostTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val context = testContext()
    private val real = DialogHostActivity.features

    @Before
    fun fake() {
        DialogHostActivity.features = { listOf(FakeDialog) + real(it) }
    }

    @After
    fun back() {
        DialogHostActivity.features = real
    }

    private fun intent(feature: String = "fake", profile: String? = null, instance: String? = null, item: String? = null) =
        QuickAdd.dialog(context, feature, profile, instance, item)

    private fun start(intent: Intent, state: Bundle? = null): ActivityController<DialogHostActivity> {
        val controller = Robolectric.buildActivity(DialogHostActivity::class.java, intent)
        if (state == null) controller.setup() else controller.setup(state)
        return controller
    }

    private fun waitFor(text: String) {
        compose.waitUntil(10_000) {
            compose.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun waitForFinish(activity: DialogHostActivity) {
        compose.waitUntil(10_000) { activity.isFinishing }
    }

    private fun type(text: String) {
        compose.waitUntil(10_000) { compose.onAllNodes(hasContentDescription("Note")).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithContentDescription("Note").performTextInput(text)
    }

    /** What the system keeps when it ends the process: only what fits in a parcel. */
    private fun killed(controller: ActivityController<DialogHostActivity>): Bundle {
        val saved = Bundle()
        controller.saveInstanceState(saved).pause().stop().destroy()
        val parcel = Parcel.obtain()
        parcel.writeBundle(saved)
        parcel.setDataPosition(0)
        return parcel.readBundle(javaClass.classLoader)!!.also { parcel.recycle() }
    }

    @Test
    fun opensForAKnownId() {
        val controller = start(intent(instance = "expense-2", item = "exp_1"))
        waitFor("profile home, item exp_1, list expense-2")
        compose.onNodeWithText("Add expense").assertExists()
        assertFalse(controller.get().isFinishing)
    }

    @Test
    fun anUnknownIdClosesQuietly() {
        assertTrue(start(intent("nope")).get().isFinishing)
        assertTrue(start(Intent(QuickAdd.ACTION).setClass(context, DialogHostActivity::class.java)).get().isFinishing)
        assertNull(ShadowDialog.getLatestDialog())
    }

    @Test
    fun anUnknownProfileClosesAndMakesNothing() {
        val controller = start(intent(profile = "gone"))
        waitForFinish(controller.get())
        assertFalse(context.databaseList().any { "gone" in it })
    }

    @Test
    fun aFeatureWithoutADialogYetClosesQuietly() {
        DialogHostActivity.features = real
        waitForFinish(start(intent("weather")).get())
        assertNull(ShadowDialog.getLatestDialog())
    }

    @Test
    fun backReturnsToTheHomeScreen() {
        val controller = start(intent())
        waitFor("profile home")
        compose.runOnUiThread { (ShadowDialog.getLatestDialog() as ComponentDialog).onBackPressedDispatcher.onBackPressed() }
        waitForFinish(controller.get())
        // Nothing of the app is opened on the way out.
        assertNull(shadowOf(controller.get()).nextStartedActivity)
    }

    @Test
    fun cancelClosesIt() {
        val controller = start(intent())
        waitFor("profile home")
        compose.onNodeWithText("Cancel").performClick()
        waitForFinish(controller.get())
    }

    @Test
    fun typedTextSurvivesRotation() {
        val controller = start(intent())
        type("Tea")
        controller.recreate()
        waitFor("Tea")
    }

    @Test
    fun typedTextSurvivesProcessDeath() {
        val first = start(intent(item = "exp_1"))
        type("Tea")
        val saved = killed(first)
        start(intent(item = "exp_1"), saved)
        waitFor("Tea")
    }

    @Test
    fun theProfileStaysAfterProcessDeathWhenAnotherOneWasOpened() {
        val first = start(intent())
        waitFor("profile home")
        val saved = killed(first)
        val other = runBlocking {
            val profiles = context.graph.profiles
            val made = profiles.create("Work", "Blue", "briefcase", Account("test@example.com"))!!
            profiles.open(made.id)
            made.id
        }
        start(intent(), saved)
        waitFor("profile home")
        // A new one goes to the profile in use.
        start(intent())
        waitFor("profile $other")
    }

    @Test
    fun anotherTargetStartsAfreshAndTheSameOneKeepsTheText() {
        val controller = start(intent(item = "exp_1"))
        waitFor("item exp_1")
        controller.newIntent(intent(item = "exp_1"))
        assertNull(shadowOf(controller.get()).nextStartedActivity)
        controller.newIntent(intent(item = "exp_2"))
        val next = shadowOf(controller.get()).nextStartedActivity
        assertEquals("exp_2", next.getStringExtra("item"))
        val fresh = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        assertEquals(fresh, next.flags and fresh)
    }

    @Test
    fun itIsClosedToOtherAppsAndStaysOutOfRecents() {
        val info = context.packageManager.getActivityInfo(ComponentName(context, DialogHostActivity::class.java), 0)
        assertFalse(info.exported)
        assertTrue(info.flags and ActivityInfo.FLAG_EXCLUDE_FROM_RECENTS != 0)
        assertEquals("me.undistracted.app.quick", info.taskAffinity)
        assertEquals(ActivityInfo.LAUNCH_SINGLE_TASK, info.launchMode)
    }

    @Test
    fun theIntentOfTheWidgetsFindsIt() {
        val sent = Intent("me.undistracted.app.DIALOG").setPackage(context.packageName)
        val found = context.packageManager.resolveActivity(sent, PackageManager.MATCH_DEFAULT_ONLY)
        assertNotNull(found)
        assertEquals(DialogHostActivity::class.java.name, found!!.activityInfo.name)
    }
}
