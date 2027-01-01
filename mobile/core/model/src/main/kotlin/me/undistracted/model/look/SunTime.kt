package me.undistracted.model.look

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.math.tan

// Port of app/utilities/sunTime.js (the USNO sunrise and sunset method).

data class Place(val lat: Double, val lon: Double)

val KATHMANDU = Place(27.7172, 85.324)

/** Both in epoch milliseconds. */
data class SunTimes(val sunrise: Long, val sunset: Long)

private const val RAD = PI / 180
private const val DEG = 180 / PI
private const val ZENITH = 90.833
private const val DAY = 86_400_000L

/** UTC decimal hours of sunrise or sunset, null when the sun does not cross the horizon. */
private fun solarHour(lat: Double, lon: Double, rising: Boolean, dayOfYear: Int): Double? {
    val lngHour = lon / 15
    val t = if (rising) dayOfYear + (6 - lngHour) / 24 else dayOfYear + (18 - lngHour) / 24
    val m = 0.9856 * t - 3.289
    var l = m + 1.916 * sin(m * RAD) + 0.02 * sin(2 * m * RAD) + 282.634
    l = ((l % 360) + 360) % 360
    var ra = DEG * atan(0.91764 * tan(l * RAD))
    ra = ((ra % 360) + 360) % 360
    ra = (ra + floor(l / 90) * 90 - floor(ra / 90) * 90) / 15
    val sinDec = 0.39782 * sin(l * RAD)
    val cosDec = cos(asin(sinDec))
    val cosH = (cos(ZENITH * RAD) - sinDec * sin(lat * RAD)) / (cosDec * cos(lat * RAD))
    if (cosH > 1 || cosH < -1) return null // polar night or midnight sun
    val h = if (rising) (360 - DEG * acos(cosH)) / 15 else (DEG * acos(cosH)) / 15
    val ut = h + ra - 0.06571 * t - 6.622 - lngHour
    return ((ut % 24) + 24) % 24
}

/** Sunrise and sunset of the local day that [now] is in, null in polar regions. */
fun getSunTimes(lat: Double, lon: Double, now: Long, zone: ZoneId): SunTimes? {
    val local = Instant.ofEpochMilli(now).atZone(zone)
    val newYear = LocalDate.of(local.year, 1, 1).atStartOfDay(zone).toInstant().toEpochMilli()
    val dayOfYear = ceil((now - newYear) / DAY.toDouble()).toInt() + 1
    val rise = solarHour(lat, lon, true, dayOfYear) ?: return null
    val set = solarHour(lat, lon, false, dayOfYear) ?: return null

    val localMidnight = now - local.toLocalTime().toNanoOfDay() / 1_000_000
    val localEnd = localMidnight + DAY

    fun instant(ut: Double): Long {
        val totalMin = floor(ut * 60 + 0.5).toLong()
        val base = Math.floorDiv(now, DAY) * DAY + totalMin * 60_000
        for (offset in longArrayOf(0, -1, 1)) {
            val ts = base + offset * DAY
            if (ts >= localMidnight && ts < localEnd) return ts
        }
        return base
    }
    return SunTimes(instant(rise), instant(set))
}

/** "light" between sunrise and sunset, else "dark". */
fun getEffectiveMode(sun: SunTimes?, now: Long): String =
    if (sun != null && now >= sun.sunrise && now < sun.sunset) "light" else "dark"

/**
 * The mode of "auto". Without a [place] it is Kathmandu, and where the sun does
 * not cross the horizon the phone's own theme ([systemDark]) decides.
 */
fun computeAutoMode(now: Long, zone: ZoneId, place: Place? = null, systemDark: Boolean = false): String {
    val at = place ?: KATHMANDU
    val sun = getSunTimes(at.lat, at.lon, now, zone) ?: return if (systemDark) "dark" else "light"
    return getEffectiveMode(sun, now)
}
