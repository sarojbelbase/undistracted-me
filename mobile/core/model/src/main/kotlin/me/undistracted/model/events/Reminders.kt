package me.undistracted.model.events

import java.time.ZoneId

// The reminder of app/bg.js checkEventReminders: 5 minutes before a timed event added here.

private const val EARLY = 5 * 60 * 1000L

/** To be told at [at]. A [key] is told once. */
data class Reminder(val key: String, val at: Long, val title: String, val endTime: String)

/** Those of events that have not started at [now], the soonest first. */
fun reminders(events: List<Event>, now: Long, zone: ZoneId): List<Reminder> = events
    .filter { !it.isGoogle && it.startDate.isNotEmpty() && it.startTime.isNotEmpty() }
    .mapNotNull { event ->
        val start = millis(event.startDate, event.startTime, zone)
        if (!(start >= now)) return@mapNotNull null
        Reminder("${event.id}_${event.startDate}_${event.startTime}", start.toLong() - EARLY, event.title, event.endTime)
    }
    .sortedBy { it.at }
