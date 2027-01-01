package me.undistracted.app.quick

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.util.Xml
import androidx.test.ext.junit.runners.AndroidJUnit4
import me.undistracted.app.FeatureRegistry
import me.undistracted.app.MainActivity
import me.undistracted.app.R
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.xmlpull.v1.XmlPullParser

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class ShortcutsTest {
    private val context = testContext()

    private fun intents(): List<Intent> {
        val parser = context.resources.getXml(R.xml.shortcuts)
        val found = mutableListOf<Intent>()
        while (parser.next() != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType == XmlPullParser.START_TAG && parser.name == "intent") {
                found += Intent.parseIntent(context.resources, parser, Xml.asAttributeSet(parser))
            }
        }
        return found
    }

    @Test
    fun theFourOpenTheDialogOfAFeature() {
        val all = intents()
        assertEquals(listOf("expense", "notes", "tasks", "pomodoro"), all.map { it.getStringExtra(QuickAdd.FEATURE) })
        all.forEach { intent ->
            assertEquals(QuickAdd.ACTION, intent.action)
            assertEquals(ComponentName(context, DialogHostActivity::class.java), intent.component)
            assertEquals(1, FeatureRegistry.all.count { it.id == intent.getStringExtra(QuickAdd.FEATURE) })
        }
    }

    @Test
    fun theLauncherEntryNamesThem() {
        val info = context.packageManager.getActivityInfo(
            ComponentName(context, MainActivity::class.java),
            PackageManager.GET_META_DATA,
        )
        assertEquals(R.xml.shortcuts, info.metaData.getInt("android.app.shortcuts"))
    }
}
