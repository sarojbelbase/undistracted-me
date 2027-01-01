package me.undistracted.model.calendar

import me.undistracted.model.events.Event
import me.undistracted.model.shared.Holiday

/** The days that have an event, port of buildEventDateSet of app/widgets/calendar/utils.js. */
fun buildEventDateSet(events: List<Event>): Set<String> = events.mapNotNullTo(LinkedHashSet()) { it.startDate.ifEmpty { null } }

/** The names of the holidays of each date, Nepali and international apart, as in app/hooks/useHolidays.js. */
data class HolidayLookup(val names: Map<String, List<String>>, val intlNames: Map<String, List<String>>)

fun holidayLookup(holidays: List<Holiday>): HolidayLookup {
    val (intl, nepali) = holidays.filter { it.date.isNotEmpty() && it.name.isNotEmpty() }.partition { it.kind == "international" }
    fun byDate(list: List<Holiday>) = list.groupBy({ it.date }, { it.name })
    return HolidayLookup(byDate(nepali), byDate(intl))
}
