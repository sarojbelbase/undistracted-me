package me.undistracted.widgets

import android.content.Context
import androidx.annotation.StringRes
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import me.undistracted.widgets.bookmark.BookmarkGlance
import me.undistracted.widgets.bookmark.BookmarkReceiver
import me.undistracted.widgets.calendar.CalendarGlance
import me.undistracted.widgets.calendar.CalendarReceiver
import me.undistracted.widgets.clock.ClockGlance
import me.undistracted.widgets.clock.ClockReceiver
import me.undistracted.widgets.countdown.CountdownGlance
import me.undistracted.widgets.countdown.CountdownReceiver
import me.undistracted.widgets.dailys.DailysGlance
import me.undistracted.widgets.dailys.DailysReceiver
import me.undistracted.widgets.datetoday.DateTodayGlance
import me.undistracted.widgets.datetoday.DateTodayReceiver
import me.undistracted.widgets.events.EventsGlance
import me.undistracted.widgets.events.EventsReceiver
import me.undistracted.widgets.expense.ExpenseGlance
import me.undistracted.widgets.expense.ExpenseReceiver
import me.undistracted.widgets.media.MediaGlance
import me.undistracted.widgets.media.MediaReceiver
import me.undistracted.widgets.notes.NotesGlance
import me.undistracted.widgets.notes.NotesReceiver
import me.undistracted.widgets.occasions.OccasionsGlance
import me.undistracted.widgets.occasions.OccasionsReceiver
import me.undistracted.widgets.pocket.PocketGlance
import me.undistracted.widgets.pocket.PocketReceiver
import me.undistracted.widgets.pomodoro.PomodoroGlance
import me.undistracted.widgets.pomodoro.PomodoroReceiver
import me.undistracted.widgets.progress.ProgressGlance
import me.undistracted.widgets.progress.ProgressReceiver
import me.undistracted.widgets.quickaccess.QuickAccessGlance
import me.undistracted.widgets.quickaccess.QuickAccessReceiver
import me.undistracted.widgets.rss.RssGlance
import me.undistracted.widgets.rss.RssReceiver
import me.undistracted.widgets.stock.StockGlance
import me.undistracted.widgets.stock.StockReceiver
import me.undistracted.widgets.subscriptions.SubscriptionsGlance
import me.undistracted.widgets.subscriptions.SubscriptionsReceiver
import me.undistracted.widgets.tasks.TasksGlance
import me.undistracted.widgets.tasks.TasksReceiver
import me.undistracted.widgets.watcher.WatcherGlance
import me.undistracted.widgets.watcher.WatcherReceiver
import me.undistracted.widgets.weather.WeatherGlance
import me.undistracted.widgets.weather.WeatherReceiver
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetSpec

/** One widget type: what draws it, its receiver and its name. */
class WidgetSlot(val widget: UmGlanceWidget, val receiver: Class<out GlanceAppWidgetReceiver>, @StringRes val title: Int) {
    val spec: WidgetSpec<*> get() = widget.spec
}

/** All 21 widgets. A feature task fills its own folder and does not touch this file. */
object WidgetRegistry {
    private fun slot(widget: UmGlanceWidget, receiver: Class<out GlanceAppWidgetReceiver>, title: Int) =
        WidgetSlot(widget, receiver, title)

    val all: List<WidgetSlot> = listOf(
        slot(ClockGlance(), ClockReceiver::class.java, R.string.w_clock_name),
        slot(DateTodayGlance(), DateTodayReceiver::class.java, R.string.w_datetoday_name),
        slot(ProgressGlance(), ProgressReceiver::class.java, R.string.w_progress_name),
        slot(CountdownGlance(), CountdownReceiver::class.java, R.string.w_countdown_name),
        slot(EventsGlance(), EventsReceiver::class.java, R.string.w_events_name),
        slot(CalendarGlance(), CalendarReceiver::class.java, R.string.w_calendar_name),
        slot(PomodoroGlance(), PomodoroReceiver::class.java, R.string.w_pomodoro_name),
        slot(NotesGlance(), NotesReceiver::class.java, R.string.w_notes_name),
        slot(WeatherGlance(), WeatherReceiver::class.java, R.string.w_weather_name),
        slot(BookmarkGlance(), BookmarkReceiver::class.java, R.string.w_bookmark_name),
        slot(QuickAccessGlance(), QuickAccessReceiver::class.java, R.string.w_quickaccess_name),
        slot(MediaGlance(), MediaReceiver::class.java, R.string.w_media_name),
        slot(StockGlance(), StockReceiver::class.java, R.string.w_stock_name),
        slot(OccasionsGlance(), OccasionsReceiver::class.java, R.string.w_occasions_name),
        slot(DailysGlance(), DailysReceiver::class.java, R.string.w_dailys_name),
        slot(RssGlance(), RssReceiver::class.java, R.string.w_rss_name),
        slot(ExpenseGlance(), ExpenseReceiver::class.java, R.string.w_expense_name),
        slot(PocketGlance(), PocketReceiver::class.java, R.string.w_pocket_name),
        slot(TasksGlance(), TasksReceiver::class.java, R.string.w_tasks_name),
        slot(WatcherGlance(), WatcherReceiver::class.java, R.string.w_watcher_name),
        slot(SubscriptionsGlance(), SubscriptionsReceiver::class.java, R.string.w_subscriptions_name),
    )

    private val byType = all.associateBy { it.spec.type }

    fun spec(type: String): WidgetSpec<*>? = byType[type]?.spec

    fun widget(type: String): UmGlanceWidget? = byType[type]?.widget

    fun specOfReceiver(className: String): WidgetSpec<*>? = all.firstOrNull { it.receiver.name == className }?.spec

    fun title(context: Context, type: String): String = byType[type]?.let { context.getString(it.title) } ?: type
}
