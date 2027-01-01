package me.undistracted.widgets.clock

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import java.time.Instant
import java.time.ZoneId
import kotlin.math.abs
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSearchField
import me.undistracted.model.clock.clockFormat
import me.undistracted.model.clock.getTimeInZone
import me.undistracted.model.clock.zoneName
import me.undistracted.model.shared.Shared
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SegmentedRow
import me.undistracted.widgets.core.WidgetPanel

private const val LIMIT = 2
private const val ROWS = 4

/** Offered before anything is typed, as in app/widgets/clock/Settings.jsx. */
private val COMMON = listOf(
    "Europe/London", "America/New_York", "Asia/Kathmandu", "Asia/Tokyo", "Asia/Dubai", "Australia/Sydney",
)

/** Minutes [tz] is ahead of [zone] at [now]. An unknown id counts as the phone's own. */
private fun minutesAhead(tz: String, now: Long, zone: ZoneId): Int {
    val there = runCatching { ZoneId.of(tz) }.getOrDefault(zone)
    val at = Instant.ofEpochMilli(now)
    return (there.rules.getOffset(at).totalSeconds - zone.rules.getOffset(at).totalSeconds) / 60
}

/** The time format and up to two cities under the time. */
object ClockPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val format = (scope.settings["format"] as? JsonPrimitive)?.content ?: "system"
        SegmentedRow(
            stringResource(R.string.w_clock_format),
            stringResource(R.string.w_clock_format_hint),
            listOf(
                UmOption("system", stringResource(R.string.w_follow)),
                UmOption("24h", stringResource(R.string.w_clock_24)),
                UmOption("12h", stringResource(R.string.w_clock_12)),
            ),
            format,
        ) { scope.set("format", JsonPrimitive(it)) }
        Cities(scope, format)
    }

    @Composable
    private fun Cities(scope: PanelScope, format: String) {
        val chosen = (scope.settings["timezones"] as? JsonArray).orEmpty()
            .mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
            .take(LIMIT)
        val inSettings by produceState<String?>(null, scope.ws) {
            scope.ws.settings.app("clockFormat") { (it as? JsonPrimitive)?.content }.collect { value = it }
        }
        val clock = clockFormat(format, inSettings == "12h")
        var query by rememberSaveable { mutableStateOf("") }
        var full by remember(chosen) { mutableStateOf(false) }

        fun there(tz: String): String {
            val time = getTimeInZone(tz, clock, scope.now, scope.zone)
            return time.period?.let { "${time.time.removePrefix("0")} $it" } ?: time.time
        }

        @Composable
        fun offset(tz: String): String {
            val ahead = minutesAhead(tz, scope.now, scope.zone)
            if (ahead == 0) return stringResource(R.string.w_clock_same)
            val words = listOfNotNull(
                (abs(ahead) / 60).takeIf { it > 0 }?.let { "${it}h" },
                (abs(ahead) % 60).takeIf { it > 0 }?.let { "${it}m" },
            ).joinToString(" ")
            return stringResource(if (ahead > 0) R.string.w_clock_ahead else R.string.w_clock_behind, words)
        }

        fun write(list: List<String>) = scope.set("timezones", JsonArray(list.map(::JsonPrimitive)))

        Column(Modifier.fillMaxWidth()) {
            UmRow(stringResource(R.string.w_clock_more), description = stringResource(R.string.w_clock_more_hint))
            for (tz in chosen) {
                val name = zoneName(tz)
                val remove = stringResource(R.string.w_clock_remove, name)
                UmRow(
                    name,
                    description = "${offset(tz)} · ${there(tz)}",
                    trailing = { UmIconButton(UmIcons.XLg, remove, { write(chosen - tz) }) },
                )
            }
            UmSearchField(query, { query = it }, label = stringResource(R.string.w_clock_search))
            val wanted = query.trim().lowercase()
            val zones = Shared.timeZones.items
            val found = if (wanted.isEmpty()) {
                COMMON.mapNotNull { tz -> zones.firstOrNull { it.tz == tz } }
            } else {
                zones.filter { z -> listOf(z.name, z.tz, z.cities).any { wanted in it.lowercase() } }
            }.filter { it.tz !in chosen }.take(ROWS)
            if (full) Text(stringResource(R.string.w_clock_two), style = UmTheme.type.caption.copy(color = UmTheme.colors.danger))
            for (z in found) {
                UmRow(
                    z.name,
                    description = "${offset(z.tz)} · ${there(z.tz)}",
                    onClick = {
                        if (chosen.size >= LIMIT) {
                            full = true
                        } else {
                            query = ""
                            write(chosen + z.tz)
                        }
                    },
                )
            }
            if (found.isEmpty()) Text(stringResource(R.string.w_clock_none), style = UmTheme.type.caption)
        }
    }
}
