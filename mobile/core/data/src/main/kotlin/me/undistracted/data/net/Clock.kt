package me.undistracted.data.net

/** The time in ms. A test brings its own. */
fun interface Clock {
    fun now(): Long
}

object DeviceClock : Clock {
    override fun now() = System.currentTimeMillis()
}
