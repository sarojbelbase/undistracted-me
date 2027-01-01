package me.undistracted.design.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.R
import me.undistracted.design.UmTheme
import me.undistracted.design.UmType
import me.undistracted.model.time.adToBs
import me.undistracted.model.time.bsToAd
import java.time.LocalDate
import java.time.LocalTime

enum class UmDateMode { Date, Time, DateTime }

/** A date and a time, each null until it is set. The date is always the AD one. */
data class UmDateTime(val date: LocalDate? = null, val time: LocalTime? = null)

/** A day as a calendar shows it. Months count from 1. */
data class UmYmd(val year: Int, val month: Int, val day: Int)

/** How a calendar reads an AD date and back. [toAd] is null for a day that is not there. */
class UmBsCalendar(val toBs: (LocalDate) -> UmYmd?, val toAd: (UmYmd) -> LocalDate?) {
    companion object {
        /** Bikram Sambat, from core:model. */
        val Nepali = UmBsCalendar(
            toBs = { d ->
                adToBs(d.year, d.monthValue, d.dayOfMonth)?.split(' ')?.map { it.toInt() }?.let { (y, m, day) -> UmYmd(y, m, day) }
            },
            toAd = { v -> bsToAd(v.year, v.month, v.day)?.let(LocalDate::parse) },
        )
    }
}

/** The stored `dateFormat` value that shows Bikram Sambat. */
private const val BIKRAM_SAMBAT = "bikramSambat"

private class Calendar(val bs: UmBsCalendar?) {
    fun show(date: LocalDate): UmYmd = bs?.toBs?.invoke(date) ?: UmYmd(date.year, date.monthValue, date.dayOfMonth)

    private fun exact(v: UmYmd): LocalDate? =
        if (bs != null) bs.toAd(v) else runCatching { LocalDate.of(v.year, v.month, v.day) }.getOrNull()

    /** [v] with the month and the day brought into range, or null when the year is not there. */
    fun date(v: UmYmd): LocalDate? {
        val month = v.month.coerceIn(1, 12)
        var day = v.day.coerceIn(1, 32)
        while (day > 27) {
            exact(UmYmd(v.year, month, day))?.let { return it }
            day--
        }
        return exact(UmYmd(v.year, month, day))
    }
}

/**
 * The twin of SegmentedDateTime.jsx: month, day, year, hour and minute, each a
 * part of one field. Digits move on to the next part by themselves.
 * [dateFormat] "bikramSambat" shows the date in [bs]. [today] fills what is not typed yet.
 */
@Composable
fun UmSegmentedDateTime(
    value: UmDateTime,
    onChange: (UmDateTime) -> Unit,
    label: String,
    today: LocalDate,
    modifier: Modifier = Modifier,
    mode: UmDateMode = UmDateMode.DateTime,
    dateFormat: String = "gregorian",
    bs: UmBsCalendar = UmBsCalendar.Nepali,
    clock24: Boolean = true,
) {
    val nepali = dateFormat == BIKRAM_SAMBAT
    val calendar = Calendar(if (nepali) bs else null)
    val months = stringArrayResource(if (nepali) R.array.ui_months_bs else R.array.ui_months)
    val shown = value.date?.let(calendar::show)
    val base = shown ?: calendar.show(today)
    val time = value.time
    val latest by rememberUpdatedState(value)
    val requesters = remember { List(5) { FocusRequester() } }
    val colors = UmTheme.colors

    fun setDate(v: UmYmd) {
        calendar.date(v)?.let { onChange(latest.copy(date = it)) }
    }
    fun setTime(hour: Int = time?.hour ?: 0, minute: Int = time?.minute ?: 0) {
        onChange(latest.copy(time = LocalTime.of(hour.coerceIn(0, 23), minute.coerceIn(0, 59))))
    }
    val dated = mode != UmDateMode.Time
    val timed = mode != UmDateMode.Date
    val lastPart = if (timed) 4 else 2

    @Composable
    fun part(i: Int, name: String, text: String?, empty: String, digits: Int, max: Int, width: Dp, commit: (Int) -> Unit) {
        Segment(
            name = "$label, $name",
            shown = text,
            empty = empty,
            digits = digits,
            max = max,
            width = width,
            requester = requesters[i],
            next = if (i < lastPart) requesters[i + 1] else null,
            commit = commit,
        )
    }

    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        UmText(label, UmTheme.type.label, Modifier.clearAndSetSemantics {})
        FlowRow(Modifier.fillMaxWidth().umFieldFace(label, false).padding(horizontal = 4.dp), Arrangement.spacedBy(8.dp)) {
            if (dated) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    part(0, stringResource(R.string.ui_month), shown?.let { months[it.month - 1] }, "MM", 2, 12, 48.dp) {
                        setDate(base.copy(month = it))
                    }
                    Mark("/")
                    part(1, stringResource(R.string.ui_day), shown?.let { "%02d".format(it.day) }, "DD", 2, 32, 48.dp) {
                        setDate(base.copy(day = it))
                    }
                    Mark("/")
                    part(2, stringResource(R.string.ui_year), shown?.year?.toString(), "YYYY", 4, 9999, 60.dp) {
                        setDate(base.copy(year = it))
                    }
                }
            }
            if (timed) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val pm = (time?.hour ?: 0) >= 12
                    val hour = time?.let { if (clock24) it.hour else (it.hour + 11) % 12 + 1 }
                    part(3, stringResource(R.string.ui_hour), hour?.let { "%02d".format(it) }, "HH", 2, if (clock24) 23 else 12, 48.dp) {
                        setTime(hour = if (clock24) it else it % 12 + if (pm) 12 else 0)
                    }
                    Mark(":")
                    part(4, stringResource(R.string.ui_minute), time?.let { "%02d".format(it.minute) }, "MM", 2, 59, 48.dp) {
                        setTime(minute = it)
                    }
                    if (!clock24) {
                        val half = stringResource(if (pm) R.string.ui_pm else R.string.ui_am)
                        Box(
                            Modifier
                                .umPress({ setTime(hour = ((time?.hour ?: 0) + 12) % 24) })
                                .semantics { contentDescription = "$label, $half" },
                            Alignment.Center,
                        ) {
                            UmText(half, UmTheme.type.body.copy(fontWeight = FontWeight.Bold, color = colors.accent))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Mark(text: String) {
    UmText(text, UmTheme.type.body.copy(color = UmTheme.colors.ink5), Modifier.clearAndSetSemantics {})
}

/** One part: shows its value, takes digits while it has focus. */
@Composable
private fun Segment(
    name: String,
    shown: String?,
    empty: String,
    digits: Int,
    max: Int,
    width: Dp,
    requester: FocusRequester,
    next: FocusRequester?,
    commit: (Int) -> Unit,
) {
    val colors = UmTheme.colors
    val focus = LocalFocusManager.current
    var focused by remember { mutableStateOf(false) }
    var typed by remember { mutableStateOf("") }
    val send by rememberUpdatedState(commit)
    val style = UmTheme.type.body.copy(
        fontSize = 14.sp,
        fontWeight = FontWeight.SemiBold,
        textAlign = TextAlign.Center,
        fontFeatureSettings = UmType.TABULAR,
        color = if (focused) colors.accent else colors.ink1,
    )
    fun take(text: String) {
        val number = text.toIntOrNull() ?: return
        // A year is only itself when all four digits are there. No part starts at 0 but the time.
        if (digits == 4 && text.length < 4) return
        if (number == 0 && max <= 32) return
        send(number)
    }
    fun move() {
        if (next != null) next.requestFocus() else focus.clearFocus()
    }
    BasicTextField(
        value = typed,
        onValueChange = { input ->
            val clean = input.filter { it.isDigit() }.takeLast(digits)
            typed = clean
            val number = clean.toIntOrNull() ?: return@BasicTextField
            // Done when full, or when one more digit could not follow.
            if (clean.length == digits || (digits < 4 && number * 10 > max)) {
                take(clean)
                typed = ""
                move()
            }
        },
        singleLine = true,
        textStyle = style,
        cursorBrush = SolidColor(colors.accent),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = if (next != null) ImeAction.Next else ImeAction.Done),
        keyboardActions = KeyboardActions(onNext = { move() }, onDone = { focus.clearFocus() }),
        modifier = Modifier
            // Wider with larger text, or a year breaks in two.
            .width(width * LocalDensity.current.fontScale.coerceAtLeast(1f))
            .height(TOUCH)
            .focusRequester(requester)
            .onFocusChanged {
                if (focused && !it.isFocused) {
                    take(typed)
                    typed = ""
                }
                focused = it.isFocused
            }
            .semantics {
                contentDescription = name
                stateDescription = shown ?: empty
            },
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().height(TOUCH), Alignment.Center) {
                if (typed.isEmpty()) {
                    UmText(
                        shown ?: empty,
                        if (shown == null && !focused) style.copy(color = colors.ink5) else style,
                        Modifier.clearAndSetSemantics {},
                    )
                }
                inner()
            }
        },
    )
}
