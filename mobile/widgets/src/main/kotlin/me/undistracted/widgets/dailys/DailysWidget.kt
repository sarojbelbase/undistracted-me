package me.undistracted.widgets.dailys

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull
import me.undistracted.data.dailys.DailysData
import me.undistracted.data.store.Workspace
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.model.dailys.SHORT_LINE
import me.undistracted.model.dailys.dayIndex
import me.undistracted.model.dailys.nextDay
import me.undistracted.model.dailys.pickForDay
import me.undistracted.model.dailys.pickShort
import me.undistracted.model.shared.Shared
import me.undistracted.widgets.R
import me.undistracted.widgets.core.AUTO
import me.undistracted.widgets.core.FaceBox
import me.undistracted.widgets.core.LocalWidgetKey
import me.undistracted.widgets.core.TextFit
import me.undistracted.widgets.core.UmGlanceWidget
import me.undistracted.widgets.core.WidgetCard
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPusher
import me.undistracted.widgets.core.WidgetSpec
import me.undistracted.widgets.core.key

// Parts by rank: the line, who said it or what kind it is.

private const val STEP = "step"

/** One line to read and a short one for where it does not fit whole. [mode] names what it is. */
@Serializable
data class DailyData(
    val mode: String = "quote",
    val text: String = "",
    val author: String = "",
    val shortText: String = "",
    val shortAuthor: String = "",
)

/** How many taps on the card are on this phone. */
private fun stepOf(local: JsonObject): Long = (local[STEP] as? JsonPrimitive)?.longOrNull ?: 0L

private fun quoteOf(day: Long, step: Long): DailyData {
    val quotes = Shared.quotes
    val main = pickForDay(quotes, day + step)
    // After a tap the short one moves on too, else the small card would seem dead.
    val short = if (step == 0L) {
        pickShort(quotes, day) { it.text }
    } else {
        pickForDay(quotes.filter { it.text.length <= SHORT_LINE }, day + step)
    }
    return DailyData("quote", main.text, main.author, short.text, short.author)
}

private fun factOf(day: Long, step: Long): DailyData {
    val facts = Shared.facts
    val main = pickForDay(facts, day + step)
    val short = if (step == 0L) {
        pickShort(facts, day) { it.text }
    } else {
        pickForDay(facts.filter { it.text.length <= SHORT_LINE }, day + step)
    }
    return DailyData("fact", main.text, shortText = short.text)
}

/** A quote, joke or fact. The day picks it and a tap shows the next one. */
object DailysWidget : WidgetSpec<DailyData> {
    override val type = "dailys"
    override val serializer = DailyData.serializer()
    override val panel = DailysPanel

    private suspend fun mode(ws: Workspace, instanceId: String): String {
        val stored = (ws.settings.widget(instanceId).first()["mode"] as? JsonPrimitive)?.content
        return if (stored == "joke" || stored == "fact") stored else "quote"
    }

    override suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): DailyData {
        val day = dayIndex(now)
        val step = stepOf(key.local)
        return when (mode(ws, key.instanceId)) {
            "fact" -> factOf(day, step)
            // Without internet a quote stands in.
            "joke" -> DailysData.joke(ws, day, step, now)?.let { DailyData("joke", it) } ?: quoteOf(day, step)
            else -> quoteOf(day, step)
        }
    }

    // The settings and the step are watched already.
    override fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit> = flowOf(Unit)

    /** The day turns at UTC midnight, as in the extension. */
    override suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long = nextDay(now)

    override suspend fun summary(ws: Workspace, instanceId: String): String =
        mode(ws, instanceId).replaceFirstChar { it.uppercase() }

    override fun samples(): Map<String, DailyData> {
        val short = "I can resist everything except temptation."
        val full = DailyData("quote", short, "Oscar Wilde", short, "Oscar Wilde")
        val longest = Shared.quotes.maxBy { it.text.length }
        val fact = Shared.facts.maxBy { it.text.length }
        return linkedMapOf(
            "full" to full,
            "empty" to DailyData(),
            "long" to DailyData("quote", longest.text, longest.author, short, "Oscar Wilde"),
            "joke" to DailyData("joke", "I used to play piano by ear, but now I use my hands."),
            "fact" to DailyData("fact", fact.text, shortText = "Honey never spoils."),
        )
    }

    @Composable
    override fun Face(data: DailyData, box: FaceBox, theme: WidgetTheme) = DailyFace(data, box, theme)
}

/** A tap on the card: one step on, kept on this phone only. */
class NextRead : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val pusher = WidgetPusher.of(context) ?: return
        next(pusher, GlanceAppWidgetManager(context).getAppWidgetId(glanceId))
    }

    internal suspend fun next(pusher: WidgetPusher, appWidgetId: Int) {

        val row = pusher.binding(appWidgetId) ?: return
        val old = row.key().local
        val kept = if (old == AUTO) JsonObject(emptyMap()) else old
        pusher.bind(row.copy(local = JsonObject(kept + (STEP to JsonPrimitive(stepOf(kept) + 1))).toString()))
    }
}

private class Fitted(val text: String, val size: TextUnit, val lines: Int, val author: String)

private val LARGE = listOf(22, 20, 18, 16, 14, 13).map { it.sp }
private val SMALL = listOf(12, 11, 10).map { it.sp }
private val FOOT = 11.sp

private fun FaceBox.fit(text: String, author: String, width: Dp, height: Dp, sizes: List<TextUnit>): Fitted? {
    for (size in sizes) {
        val lines = wrap(text, width, size, 500)?.size ?: continue
        if (line(size) * lines <= height) return Fitted(text, size, lines, author)
    }
    return null
}

/** Today's line whole, else the short one, else in small type. */
private fun FaceBox.whole(data: DailyData, width: Dp, height: Dp): Fitted? {
    val sizes = if (w >= 260.dp && h >= 200.dp) LARGE else LARGE.drop(2)
    val short = data.shortText.ifEmpty { data.text }
    val author = if (data.shortText.isEmpty()) data.author else data.shortAuthor
    return fit(data.text, data.author, width, height, sizes)
        ?: fit(short, author, width, height, sizes)
        ?: fit(data.text, data.author, width, height, SMALL)
        ?: fit(short, author, width, height, SMALL)
}

/** The start of the short line, as much as fits. */
private fun FaceBox.cut(data: DailyData, width: Dp, height: Dp): Fitted? {
    val text = data.shortText.ifEmpty { data.text }
    var max = text.length - 1
    while (max > 0) {
        val part = TextFit.cut(text, max).trimEnd()
        if (part.isEmpty()) return null
        fit("$part…", "", width, height, SMALL.takeLast(2))?.let { return it }
        max = part.length - 1
    }
    return null
}

@Composable
private fun DailyFace(data: DailyData, box: FaceBox, theme: WidgetTheme) {
    val context = LocalContext.current
    val next = LocalWidgetKey.current?.let { actionRunCallback<NextRead>() }
    val kind = context.getString(
        when (data.mode) {
            "joke" -> R.string.w_dailys_joke
            "fact" -> R.string.w_dailys_fact
            else -> R.string.w_dailys_quote
        },
    )
    val text = data.text.ifEmpty { context.getString(R.string.w_dailys_none) }
    val said = listOf(text, data.author, context.getString(R.string.w_dailys_next)).filter { it.isNotEmpty() }.joinToString(". ")
    WidgetCard(theme, box, next, said, alignment = Alignment.Center) {
        val width = box.innerWidth
        val height = box.innerHeight
        val shown = data.copy(text = text)
        val foot = box.line(FOOT) + 4.dp
        val withFoot = if (box.w >= 72.dp && height > foot) box.whole(shown, width, height - foot) else null
        val bare = if (withFoot == null && box.w >= 72.dp && box.h >= 56.dp) {
            box.whole(shown, width, height) ?: box.cut(shown, width, height)
        } else {
            null
        }
        val part = withFoot ?: bare
        if (part == null) {
            Image(
                ImageProvider(UmIcons.ChatLeftQuoteFill),
                contentDescription = null,
                modifier = GlanceModifier.size(20.dp),
                colorFilter = ColorFilter.tint(theme.color(Token.Ink3)),
            )
            return@WidgetCard
        }
        Column(GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically, horizontalAlignment = Alignment.CenterHorizontally) {
            Words(part.text, part.size, theme.color(Token.Ink1), FontWeight.Medium, part.lines)
            if (withFoot != null) {
                // Who said it, else what it is.
                val author = part.author.takeIf { it.isNotEmpty() && TextFit.width(it, FOOT, 700, box.fontScale) <= width }
                val words = author ?: kind.takeIf { TextFit.width(it, FOOT, 700, box.fontScale) <= width }
                if (words != null) {
                    Box(GlanceModifier.fillMaxWidth().height(foot), contentAlignment = Alignment.BottomCenter) {
                        Words(words, FOOT, theme.color(Token.Ink3), FontWeight.Bold, 1)
                    }
                }
            }
        }
    }
}

@Composable
private fun Words(text: String, size: TextUnit, color: ColorProvider, weight: FontWeight, lines: Int) = Text(
    text,
    modifier = GlanceModifier.fillMaxWidth(),
    style = TextStyle(color = color, fontSize = size, fontWeight = weight, textAlign = TextAlign.Center),
    maxLines = lines,
)

class DailysGlance : UmGlanceWidget(DailysWidget)

class DailysReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = DailysGlance()
}
