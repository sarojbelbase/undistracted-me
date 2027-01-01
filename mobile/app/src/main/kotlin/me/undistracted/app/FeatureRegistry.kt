package me.undistracted.app

import me.undistracted.app.bookmark.BookmarkEntry
import me.undistracted.app.calendar.CalendarEntry
import me.undistracted.app.clock.ClockEntry
import me.undistracted.app.countdown.CountdownEntry
import me.undistracted.app.dailys.DailysEntry
import me.undistracted.app.datetoday.DateTodayEntry
import me.undistracted.app.events.EventsEntry
import me.undistracted.app.expense.ExpenseEntry
import me.undistracted.app.media.MediaEntry
import me.undistracted.app.notes.NotesEntry
import me.undistracted.app.occasions.OccasionsEntry
import me.undistracted.app.pocket.PocketEntry
import me.undistracted.app.pomodoro.PomodoroEntry
import me.undistracted.app.progress.ProgressEntry
import me.undistracted.app.quickaccess.QuickAccessEntry
import me.undistracted.app.routines.RoutinesEntry
import me.undistracted.app.rss.RssEntry
import me.undistracted.app.settings.accounts.AccountsEntry
import me.undistracted.app.settings.appearance.AppearanceEntry
import me.undistracted.app.settings.general.GeneralEntry
import me.undistracted.app.settings.notifications.NotificationsEntry
import me.undistracted.app.settings.widgets.BatteryEntry
import me.undistracted.app.stock.StockEntry
import me.undistracted.app.subscriptions.SubscriptionsEntry
import me.undistracted.app.tasks.TasksEntry
import me.undistracted.app.watcher.WatcherEntry
import me.undistracted.app.weather.WeatherEntry

/** Every feature of the app, in the order of the lists. */
object FeatureRegistry {
    val all: List<FeatureEntry> = listOf(
        ExpenseEntry,
        NotesEntry,
        TasksEntry,
        EventsEntry,
        CalendarEntry,
        CountdownEntry,
        OccasionsEntry,
        SubscriptionsEntry,
        PocketEntry,
        PomodoroEntry,
        StockEntry,
        RssEntry,
        WatcherEntry,
        RoutinesEntry,
        ClockEntry,
        DateTodayEntry,
        ProgressEntry,
        WeatherEntry,
        BookmarkEntry,
        QuickAccessEntry,
        MediaEntry,
        DailysEntry,
        AppearanceEntry,
        GeneralEntry,
        NotificationsEntry,
        BatteryEntry,
        AccountsEntry,
    )
}
