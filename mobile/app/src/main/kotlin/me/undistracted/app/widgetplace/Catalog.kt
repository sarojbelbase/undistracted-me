package me.undistracted.app.widgetplace

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import me.undistracted.app.R
import me.undistracted.design.UmIcons
import me.undistracted.widgets.core.FaceSize
import me.undistracted.widgets.R as W

/** The groups of the Widget place, as app/widgets/catalog/groups.js has them. */
internal enum class Group(val id: String, @StringRes val label: Int, @StringRes val keywords: Int? = null) {
    Time("time", R.string.widgetplace_group_time),
    Focus("focus", R.string.widgetplace_group_focus),
    Plan("plan", R.string.widgetplace_group_plan),
    Money("money", R.string.widgetplace_group_money, R.string.widgetplace_group_money_keys),
    Info("info", R.string.widgetplace_group_info),
    Links("links", R.string.widgetplace_group_links),
}

/** One widget of the extension. [needs] is what stands under its face without an account. */
internal class CatalogEntry(
    val type: String,
    val group: Group,
    @StringRes val title: Int,
    @StringRes val line: Int,
    @StringRes val keywords: Int,
    @DrawableRes val icon: Int,
    @StringRes val needs: Int? = null,
    /** It takes the full width of the list, and [tall] ones twice the height. */
    val wide: Boolean = false,
    val tall: Boolean = false,
) {
    /** The size its face is shown at. */
    val face: FaceSize get() = when {
        tall -> FaceSize.Large
        wide -> FaceSize.Medium
        else -> FaceSize.Small
    }
}

/** All 21 widgets in the order of the extension. A test compares it with the extension's files. */
internal val CATALOG: List<CatalogEntry> = listOf(
    CatalogEntry(
        "clock", Group.Time, W.string.w_clock_name, R.string.widgetplace_line_clock,
        R.string.widgetplace_keys_clock, UmIcons.ClockFill,
    ),
    CatalogEntry(
        "dateToday", Group.Time, W.string.w_datetoday_name, R.string.widgetplace_line_datetoday,
        R.string.widgetplace_keys_datetoday, UmIcons.CalendarDateFill,
    ),
    CatalogEntry(
        "calendar", Group.Time, W.string.w_calendar_name, R.string.widgetplace_line_calendar,
        R.string.widgetplace_keys_calendar, UmIcons.Calendar3,
        wide = true, tall = true,
    ),
    CatalogEntry(
        "progress", Group.Time, W.string.w_progress_name, R.string.widgetplace_line_progress,
        R.string.widgetplace_keys_progress, UmIcons.BarChartFill,
    ),
    CatalogEntry(
        "pomodoro", Group.Focus, W.string.w_pomodoro_name, R.string.widgetplace_line_pomodoro,
        R.string.widgetplace_keys_pomodoro, UmIcons.StopwatchFill,
    ),
    CatalogEntry(
        "tasks", Group.Focus, W.string.w_tasks_name, R.string.widgetplace_line_tasks,
        R.string.widgetplace_keys_tasks, UmIcons.CheckCircleFill,
        wide = true,
    ),
    CatalogEntry(
        "notes", Group.Focus, W.string.w_notes_name, R.string.widgetplace_line_notes,
        R.string.widgetplace_keys_notes, UmIcons.StickyFill,
        wide = true,
    ),
    CatalogEntry(
        "events", Group.Plan, W.string.w_events_name, R.string.widgetplace_line_events,
        R.string.widgetplace_keys_events, UmIcons.CalendarEventFill, R.string.widgetplace_needs_events,
        wide = true,
    ),
    CatalogEntry(
        "occasions", Group.Plan, W.string.w_occasions_name, R.string.widgetplace_line_occasions,
        R.string.widgetplace_keys_occasions, UmIcons.BalloonFill,
        wide = true,
    ),
    CatalogEntry(
        "countdown", Group.Plan, W.string.w_countdown_name, R.string.widgetplace_line_countdown,
        R.string.widgetplace_keys_countdown, UmIcons.HourglassSplit,
    ),
    CatalogEntry(
        "expense", Group.Money, W.string.w_expense_name, R.string.widgetplace_line_expense,
        R.string.widgetplace_keys_expense, UmIcons.WalletFill,
        wide = true, tall = true,
    ),
    CatalogEntry(
        "stock", Group.Money, W.string.w_stock_name, R.string.widgetplace_line_stock,
        R.string.widgetplace_keys_stock, UmIcons.GraphUpArrow,
        wide = true,
    ),
    CatalogEntry(
        "subscriptions", Group.Money, W.string.w_subscriptions_name, R.string.widgetplace_line_subscriptions,
        R.string.widgetplace_keys_subscriptions, UmIcons.CreditCard2FrontFill,
        wide = true,
    ),
    CatalogEntry(
        "weather", Group.Info, W.string.w_weather_name, R.string.widgetplace_line_weather,
        R.string.widgetplace_keys_weather, UmIcons.CloudSunFill,
        wide = true,
    ),
    CatalogEntry(
        "rss", Group.Info, W.string.w_rss_name, R.string.widgetplace_line_rss,
        R.string.widgetplace_keys_rss, UmIcons.Rss,
        wide = true,
    ),
    CatalogEntry(
        "dailys", Group.Info, W.string.w_dailys_name, R.string.widgetplace_line_dailys,
        R.string.widgetplace_keys_dailys, UmIcons.ChatLeftQuoteFill,
    ),
    CatalogEntry(
        "media", Group.Info, W.string.w_media_name, R.string.widgetplace_line_media,
        R.string.widgetplace_keys_media, UmIcons.MediaIcon,
        wide = true,
    ),
    CatalogEntry(
        "bookmark", Group.Links, W.string.w_bookmark_name, R.string.widgetplace_line_bookmark,
        R.string.widgetplace_keys_bookmark, UmIcons.BookmarkStarFill,
    ),
    // Top sites cannot work on a phone: the same place holds the bookmarks.
    CatalogEntry(
        "quickAccess", Group.Links, R.string.widgetplace_name_quickaccess, R.string.widgetplace_line_quickaccess,
        R.string.widgetplace_keys_quickaccess, UmIcons.Grid3x3GapFill,
        wide = true,
    ),
    CatalogEntry(
        "pocket", Group.Links, W.string.w_pocket_name, R.string.widgetplace_line_pocket,
        R.string.widgetplace_keys_pocket, UmIcons.PocketIcon,
        wide = true,
    ),
    CatalogEntry(
        "watcher", Group.Links, W.string.w_watcher_name, R.string.widgetplace_line_watcher,
        R.string.widgetplace_keys_watcher, UmIcons.WatcherIcon,
        wide = true,
    ),
)

internal fun entryOf(type: String): CatalogEntry? = CATALOG.firstOrNull { it.type == type }
