package me.undistracted.data

import me.undistracted.data.alarm.NoticeSource
import me.undistracted.data.bookmark.BookmarkData
import me.undistracted.data.calendar.CalendarData
import me.undistracted.data.clock.ClockData
import me.undistracted.data.countdown.CountdownData
import me.undistracted.data.dailys.DailysData
import me.undistracted.data.datetoday.DateTodayData
import me.undistracted.data.events.EventsData
import me.undistracted.data.expense.ExpenseData
import me.undistracted.data.media.MediaData
import me.undistracted.data.notes.NotesData
import me.undistracted.data.occasions.OccasionsData
import me.undistracted.data.pocket.PocketData
import me.undistracted.data.pomodoro.PomodoroData
import me.undistracted.data.progress.ProgressData
import me.undistracted.data.quickaccess.QuickAccessData
import me.undistracted.data.routines.RoutinesData
import me.undistracted.data.rss.RssData
import me.undistracted.data.stock.StockData
import me.undistracted.data.subscriptions.SubscriptionsData
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.watcher.WatcherData
import me.undistracted.data.weather.WeatherData
import me.undistracted.data.store.Workspace

/** What one feature gives the shared jobs. Its file is `<feature>/<Feature>Data.kt`. */
interface FeatureData {
    fun refreshers(ws: Workspace): List<Refresher>
    fun notices(ws: Workspace): List<NoticeSource>
}

/** Every slot, so that a feature fills its own file and no shared one. */
val featureData: List<FeatureData> = listOf(
    BookmarkData,
    CalendarData,
    ClockData,
    CountdownData,
    DailysData,
    DateTodayData,
    EventsData,
    ExpenseData,
    MediaData,
    NotesData,
    OccasionsData,
    PocketData,
    PomodoroData,
    ProgressData,
    QuickAccessData,
    RoutinesData,
    RssData,
    StockData,
    SubscriptionsData,
    TasksData,
    WatcherData,
    WeatherData,
)
