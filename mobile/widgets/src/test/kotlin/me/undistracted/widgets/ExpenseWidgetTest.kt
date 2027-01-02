package me.undistracted.widgets

import android.app.Activity
import android.app.Application
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Intent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.provideContent
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.expense.expenses
import me.undistracted.data.store.BindingRow
import me.undistracted.model.expense.Expense
import me.undistracted.widgets.core.ConfigActivity
import me.undistracted.widgets.core.CoreTest
import me.undistracted.widgets.core.TestApp
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.expense.ExpenseData
import me.undistracted.widgets.expense.ExpenseReceiver
import me.undistracted.widgets.expense.ExpenseWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], application = TestApp::class, qualifiers = "w411dp-h891dp-420dpi")
class ExpenseWidgetTest : CoreTest() {
    private val key = WidgetKey("expense", "home", "expense", JsonObject(emptyMap()))
    private val zone = ZoneId.of("UTC")
    // Friday.
    private val at = ms("2027-01-01T12:00:00Z")

    private fun ms(time: String) = Instant.parse(time).toEpochMilli()

    private fun data(key: WidgetKey = this.key) = runBlocking { ExpenseWidget.data(ws, key, at, zone) }
    private fun next() = runBlocking { ExpenseWidget.nextChange(ws, key, at, zone) }

    private fun spend(id: String, amount: Double, day: String, note: String? = null, currency: String = "USD") =
        runBlocking {
            ws.expenses.of("expense").add(
                Expense(id, amount, currency, "food", note, ms("${day}T09:00:00Z"), JsonObject(emptyMap())),
            )
        }

    private fun set(field: String, value: String) =
        runBlocking { ws.settings.setWidget("expense", field, JsonPrimitive(value)) }

    @Test
    fun pictures() = WidgetShots.sheet(ExpenseWidget)

    @Test
    fun tidy() = WidgetShots.assertTidy(ExpenseWidget)

    /** A card of the Widget place on a phone of 320 dp, with large type. */
    @Test
    fun theAmountIsTheLastThingToGo() {
        val full = ExpenseWidget.samples().getValue("full")
        WidgetShots.withFontScale(2f) {
            val size = DpSize(138.dp, 110.dp)
            val remote = WidgetShots.compose(size) { w, h -> WidgetShots.Sample(ExpenseWidget, full, w, h) }
            val context = Robolectric.buildActivity(Activity::class.java).setup().get()
            val found = mutableListOf<String>()
            fun walk(view: View) {
                if (view.visibility != View.VISIBLE) return
                if (view is TextView) found += view.text.toString()
                if (view is ViewGroup) for (i in 0 until view.childCount) walk(view.getChildAt(i))
            }
            walk(remote.apply(context, FrameLayout(context)))
            assertTrue("$found", found.any { "208" in it || "209" in it })
        }
    }

    @Test
    fun oddStatesAreTidyAtEverySize() {
        val full = ExpenseWidget.samples().getValue("full")
        val over = ExpenseWidget.samples().getValue("over")
        val cases = mapOf(
            "no budget" to full.copy(budget = null, left = null, percent = null),
            "long sign" to over.copy(range = "year", total = over.total.copy(full = "د.م.\u00A0987,654,321", short = "د.م.\u00A0987.6M")),
            "budget, nothing saved" to full.copy(rows = emptyList(), empty = true),
            "one row" to full.copy(rows = full.rows.take(1)),
        )
        for (scale in listOf(1f, 2f)) {
            WidgetShots.withFontScale(scale) {
                for ((name, data) in cases) {
                    try {
                        WidgetShots.assertTidy { w, h -> WidgetShots.Sample(ExpenseWidget, data, w, h) }
                    } catch (e: AssertionError) {
                        throw AssertionError("$name at font $scale: ${e.message}", e)
                    }
                }
            }
        }
    }

    @Test
    fun theWeekStartsOnTheDayThatWasPicked() {
        spend("a", 10.0, "2027-01-01")
        spend("b", 5.0, "2026-12-28")
        // Sunday: in the week that starts on Sunday, not in the one that starts on Monday.
        spend("c", 2.0, "2026-12-27")
        assertEquals("$\u00A015", data().total.full)
        assertEquals(ms("2027-01-04T00:00:00Z"), next())
        set("weekStartsOn", "sunday")
        assertEquals("$\u00A017", data().total.full)
        assertEquals(ms("2027-01-03T00:00:00Z"), next())
    }

    @Test
    fun monthAndYearStartAgainOnTheirFirstDay() {
        set("timeRange", "month")
        assertEquals(ms("2027-02-01T00:00:00Z"), next())
        set("timeRange", "year")
        assertEquals(ms("2028-01-01T00:00:00Z"), next())
    }

    @Test
    fun budgetLeftAndOverBudget() {
        spend("a", 30.0, "2027-01-01")
        assertNull(data().budget)
        assertNull(data().percent)
        set("weekBudget", "40")
        with(data()) {
            assertEquals(listOf("$\u00A040", "$\u00A010"), listOf(budget!!.full, left!!.full))
            assertEquals(75, percent)
            assertTrue(!over)
        }
        spend("b", 20.0, "2027-01-01")
        with(data()) {
            assertEquals("$\u00A0-10", left!!.full)
            assertEquals(125, percent)
            assertTrue(over)
        }
    }

    @Test
    fun otherCurrenciesStayInTheListAndDoNotCount() {
        spend("a", 10.0, "2027-01-01", "Tea")
        spend("b", 500.0, "2027-01-01", currency = "NPR")
        val data = data()
        assertEquals("$\u00A010", data.total.full)
        assertEquals(2, data.rows.size)
        assertEquals("Food & Drinks", data.rows.first { it.id == "b" }.title)
        assertTrue(data.rows.first { it.id == "b" }.amount.endsWith("500"))
    }

    @Test
    fun thirtyRowsAtMostNewestFirst() {
        for (i in 1..31) spend("e$i", i.toDouble(), "2026-12-%02d".format(i))
        assertEquals(30, data().rows.size)
        assertEquals("e31", data().rows.first().id)
    }

    @Test
    fun aPhoneThatHidesAmountsIsSentNone() {
        spend("a", 4321.0, "2027-01-01")
        set("weekBudget", "9000")
        val hidden = data(key.copy(local = JsonObject(mapOf("hide" to JsonPrimitive(true)))))
        val sent = kotlinx.serialization.json.Json.encodeToString(ExpenseData.serializer(), hidden)
        for (number in listOf("4,321", "4.3K", "9,000", "4,679")) assertTrue(sent, number !in sent)
        assertEquals("••••", hidden.total.full)
        assertEquals("$\u00A04,321", data().total.full)
    }

    @Test
    fun theSameRecordsGiveTheSameData() {
        spend("a", 4.0, "2027-01-01")
        assertEquals(data(), data())
    }

    // The switch is on the setup screen, which must not close itself when there is one list.
    @Test
    fun setupOffersToHideAmounts() {
        assertEquals(me.undistracted.widgets.R.string.w_expense_hide, ExpenseWidget.hideLabel)
        bindings.put(BindingRow(7, "expense", "home", "expense", "{\"hide\":true}"))
        pusher()
        val manager = AppWidgetManager.getInstance(context)
        val info = AppWidgetProviderInfo().apply {
            provider = ComponentName(context.packageName, ExpenseReceiver::class.java.name)
        }
        shadowOf(manager).addBoundWidget(7, info)
        val intent = Intent(context, ConfigActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 7)
        val activity = Robolectric.buildActivity(ConfigActivity::class.java, intent).setup().get()
        waitFor {
            ShadowLooper.idleMainLooper()
            activity.findViewById<ViewGroup>(android.R.id.content).childCount > 0
        }
        assertTrue(!activity.isFinishing)
        assertEquals("{\"hide\":true}", bindings.get(7)!!.local)
    }

    // The taps: the total opens the list, the button and a row open the dialog.
    @Test
    fun taps() {
        val full = ExpenseWidget.samples().getValue("full")
        val size = DpSize(320.dp, 300.dp)
        val widget = object : GlanceAppWidget(errorUiLayout = 0) {
            override suspend fun provideGlance(context: android.content.Context, id: GlanceId) =
                provideContent { WidgetShots.Sample(ExpenseWidget, full, size.width, size.height) }
        }
        val remote = runBlocking { widget.compose(context, size = size) }
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val density = activity.resources.displayMetrics.density
        val host = FrameLayout(activity)
        host.addView(
            remote.apply(activity, host),
            FrameLayout.LayoutParams((320 * density).toInt(), (300 * density).toInt()),
        )
        activity.setContentView(host)
        ShadowLooper.idleMainLooper()
        val application = shadowOf(context as Application)

        fun tap(name: String): List<String?> {
            val view = find(host) { it.isClickable && it.contentDescription?.startsWith(name) == true }
                ?: find(host) { it.contentDescription?.startsWith(name) == true }!!.parent as View
            view.performClick()
            ShadowLooper.idleMainLooper()
            // The click goes through Glance's trampoline to the intent of the action.
            var intent = application.nextStartedActivity
            while (intent != null && intent.action?.startsWith("me.undistracted.app.") != true) {
                @Suppress("DEPRECATION")
                intent = intent.extras?.keySet()?.firstNotNullOfOrNull { intent.extras!!.get(it) as? Intent }
            }
            checkNotNull(intent) { "no intent for $name" }
            return listOf(intent.action, intent.getStringExtra("feature"), intent.getStringExtra("instance"), intent.getStringExtra("item"))
        }

        val dialog = "me.undistracted.app.DIALOG"
        assertEquals(listOf("me.undistracted.app.OPEN", "expense", "expense", null), tap("$\u00A0208.75 spent"))
        assertEquals(listOf(dialog, "expense", "expense", null), tap("Add expense"))
        assertEquals(listOf(dialog, "expense", "expense", "exp_0"), tap("Coffee beans"))
    }

    private fun find(view: View, wanted: (View) -> Boolean): View? {
        if (view.visibility != View.VISIBLE) return null
        if (wanted(view)) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) find(view.getChildAt(i), wanted)?.let { return it }
        }
        return null
    }
}
