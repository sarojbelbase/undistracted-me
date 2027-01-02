package me.undistracted.model.dailys

// Port of app/widgets/dailys/useDailyPicks.js. The clock comes in as a parameter.

private const val DAY_MS = 86_400_000L

/** Short enough to stand whole in the smallest tile. */
const val SHORT_LINE = 90

/** The UTC day, so the line changes at UTC midnight. */
fun dayIndex(now: Long): Long = Math.floorDiv(now, DAY_MS)

/** When the day after that of [now] starts. */
fun nextDay(now: Long): Long = (dayIndex(now) + 1) * DAY_MS

fun <T> pickForDay(list: List<T>, day: Long): T = list[Math.floorMod(day, list.size.toLong()).toInt()]

/** Today's entry if it is short, else the next short one in the list. */
fun <T> pickShort(list: List<T>, day: Long, text: (T) -> String): T {
    for (i in list.indices) {
        val entry = pickForDay(list, day + i)
        if (text(entry).length <= SHORT_LINE) return entry
    }
    return pickForDay(list, day)
}
