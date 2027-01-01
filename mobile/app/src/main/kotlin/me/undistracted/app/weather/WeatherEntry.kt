package me.undistracted.app.weather

import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.design.UmIcons

/** A slot: its feature task fills it and moves it out of Hidden. */
object WeatherEntry : FeatureEntry {
    override val id = "weather"
    override val title = R.string.weather_title
    override val icon = UmIcons.CloudSunFill
}
