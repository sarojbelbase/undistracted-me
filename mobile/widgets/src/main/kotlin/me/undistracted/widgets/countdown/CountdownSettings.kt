package me.undistracted.widgets.countdown

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import me.undistracted.data.countdown.countdownSources
import me.undistracted.data.countdown.countdowns
import me.undistracted.design.ui.UmOption
import me.undistracted.model.countdown.PinChoice
import me.undistracted.model.countdown.pinChoices
import me.undistracted.model.countdown.pinKey
import me.undistracted.widgets.R
import me.undistracted.widgets.core.PanelScope
import me.undistracted.widgets.core.SelectRow
import me.undistracted.widgets.core.SettingsWrites
import me.undistracted.widgets.core.WidgetPanel

private val DAY = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH)

private class Choices(val all: List<PinChoice>, val pin: JsonObject?)

/** "Countdown to": Automatic or one of one's own. It is the pin of the extension, `k/countdown_pinned_<id>`. */
object CountdownPanel : WidgetPanel {
    @Composable
    override fun Rows(scope: PanelScope) {
        val repo = scope.ws.countdowns
        val instance = scope.key.instanceId
        val flow = remember(scope.ws, instance) {
            combine(scope.ws.countdownSources(), repo.pin(instance)) { from, pin ->
                Choices(pinChoices(from.custom, from.events, from.days, scope.now, scope.zone), pin)
            }
        }
        val loaded by produceState<Choices?>(null, flow) { flow.collect { value = it } }
        val choices = loaded ?: return
        val key = pinKey(choices.pin).orEmpty()
        val known = choices.all.any { it.key == key }
        // A task pinned on the computer is not in the list, it has its own words.
        val other = choices.pin?.get("title")?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }
        val gone = key.isNotEmpty() && !known && other == null
        val options = buildList {
            add(UmOption("", stringResource(R.string.w_countdown_automatic)))
            choices.all.forEach {
                val day = Instant.ofEpochMilli(it.at).atZone(scope.zone).format(DAY)
                add(UmOption(it.key, "${it.title} · $day"))
            }
            if (!known && other != null) add(UmOption(key, other))
        }
        SelectRow(
            stringResource(R.string.w_countdown_to),
            stringResource(if (gone) R.string.w_countdown_gone else R.string.w_countdown_to_hint),
            options,
            if (gone) "" else key,
        ) { picked ->
            val pin = choices.all.firstOrNull { it.key == picked }?.pin
            if (picked.isEmpty() || pin != null) SettingsWrites.launch { repo.setPin(instance, pin) }
        }
    }
}
