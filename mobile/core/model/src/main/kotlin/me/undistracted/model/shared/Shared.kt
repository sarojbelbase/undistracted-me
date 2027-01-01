package me.undistracted.model.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

// Data the phone shares with the extension. The JSON files are written from the extension's
// own files by mobile/tools/export-shared.mjs. Do not edit them by hand.

@Serializable
data class Defaults(val app: JsonObject, val widgets: Map<String, JsonObject>, val notificationTypes: Map<String, Boolean>)

@Serializable
data class Nepali(val monthNames: List<String>, val digits: List<String>, val years: Map<Int, List<Int>>)

@Serializable
data class Quote(val text: String, val author: String, val category: String)

@Serializable
data class Fact(val text: String, val category: String)

@Serializable
data class Greeting(val prefix: String, val label: String)

/** The greetings from the hour [from] until the next pool starts. */
@Serializable
data class GreetingPool(val from: Int, val greetings: List<Greeting>)

@Serializable
data class Currency(val code: String, val symbol: String, val name: String, val locale: String)

@Serializable
data class Currencies(val limit: Int, val items: List<Currency>)

@Serializable
data class TimeZoneInfo(val tz: String, val name: String, val offset: String, val region: String, val cities: String)

@Serializable
data class TimeZones(val regions: List<String>, val items: List<TimeZoneInfo>)

@Serializable
data class LookAwayMessage(val title: String, val subtitle: String)

@Serializable
data class Accent(val name: String, val hex: String, val fg: String, val darkHex: String, val darkFg: String)

@Serializable
data class PaletteTone(
    val ground: String, val surface: String, val surface2: String, val border: String,
    val ink: String, val sub: String, val muted: String, val accent: String, val accentFg: String,
)

@Serializable
data class Palette(val id: String, val name: String, val light: PaletteTone, val dark: PaletteTone)

@Serializable
data class RetroColor(val id: String, val name: String, val hex: String)

@Serializable
data class Retro(
    val colors: List<RetroColor>,
    val tiles: List<RetroColor>,
    val black: String,
    val white: String,
    val byType: Map<String, String>,
)

@Serializable
data class Feed(val id: String, val label: String, val url: String, val category: String)

@Serializable
data class FeedCategory(val id: String, val label: String)

@Serializable
data class Feeds(val items: List<Feed>, val categories: List<FeedCategory>)

@Serializable
data class SubscriptionPreset(val id: String, val name: String, val color: String)

/** Colors the phone draws where the extension has none of its own: special day avatars and subscriptions. */
@Serializable
data class WidgetColors(val avatars: List<String>, val subscriptionFallback: List<String>)

@Serializable
data class Category(val id: String, val label: String, val description: String)

/** Words of one notice. Parts such as {title} or {mins} are filled in by the app. */
@Serializable
data class NoticeText(val title: String, val message: String, val priority: Int)

@Serializable
data class SyncList(
    val at: String,
    val key: String,
    val id: String = "id",
    val cl: Boolean = false,
    val newestFirst: Boolean = false,
    val skipsGoogle: Boolean = false,
)

@Serializable
data class SyncPrefs(val at: String, val key: String)

/** The field lists of app/sync/map.js. */
@Serializable
data class SyncFields(
    val localSettings: List<String>,
    val groups: List<String>,
    val localWidgetSettings: List<String>,
    val plain: List<String>,
    val lists: List<SyncList>,
    val prefs: List<SyncPrefs>,
    val shardOf: Map<String, String>,
    val shards: List<String>,
)

@Serializable
data class ProfileRules(
    val homeId: String,
    val homeName: String,
    val maxName: Int,
    val maxProfiles: Int,
    val colors: List<String>,
    val icons: List<String>,
)

@Serializable
data class Holiday(val date: String, val name: String, val kind: String)

@Serializable
data class Holidays(val generatedAt: String, val holidays: List<Holiday>)

/** Each value is read from its file the first time it is used. */
object Shared {
    val defaults: Defaults by lazy { read("defaults") }
    val nepali: Nepali by lazy { read("nepali") }
    val nepaliMonths: Map<Int, List<Int>> get() = nepali.years
    val quotes: List<Quote> by lazy { read("quotes") }
    val facts: List<Fact> by lazy { read("facts") }
    val greetings: List<GreetingPool> by lazy { read("greetings") }
    val currencies: Currencies by lazy { read("currencies") }
    val timeZones: TimeZones by lazy { read("timezones") }
    val lookAway: List<LookAwayMessage> by lazy { read("lookaway") }
    val accents: List<Accent> by lazy { read("accents") }
    val palettes: List<Palette> by lazy { read("palettes") }
    val retro: Retro by lazy { read("retro") }
    val feeds: Feeds by lazy { read("feeds") }
    val subscriptions: List<SubscriptionPreset> by lazy { read("subscriptions") }
    val widgetColors: WidgetColors by lazy { read("widgetColors") }
    val categories: List<Category> by lazy { read("categories") }
    val notices: Map<String, NoticeText> by lazy { read("notices") }
    val sync: SyncFields by lazy { read("sync") }
    val profiles: ProfileRules by lazy { read("profiles") }
    val holidays: Holidays by lazy { read("holidays") }

    /** "<style>/<mode>/<accent>/<palette>" to token values. `*` stands where the part changes nothing. */
    val tokenSets: Map<String, Map<String, String>> by lazy { read("tokens") }

    /**
     * The tokens of a look. A value is "#aarrggbb" for a plain color, else the CSS as written.
     * The names must be ones that exist: clean a stored look first.
     */
    fun tokens(style: String, dark: Boolean, accent: String, palette: String): Map<String, String> {
        val mode = if (dark) "dark" else "light"
        val key = if (style == "solid") "$style/$mode/*/$palette" else "$style/$mode/$accent/*"
        return tokenSets.getValue(key)
    }

    private inline fun <reified T> read(name: String): T {
        val path = "/shared/$name.json"
        val stream = checkNotNull(Shared::class.java.getResourceAsStream(path)) { "missing $path" }
        return Json.decodeFromString<T>(stream.use { it.readBytes().decodeToString() })
    }
}
