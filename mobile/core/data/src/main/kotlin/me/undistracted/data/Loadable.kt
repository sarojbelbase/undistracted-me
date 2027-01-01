package me.undistracted.data

/** Why what is shown may not be the newest. */
sealed interface Problem {
    data object Offline : Problem
    data object SignedOut : Problem
    data object NoScope : Problem
    data object Full : Problem
    data object Newer : Problem
    data object LegacyOnly : Problem
    data object Failed : Problem
}

/** What there is to show: [value], when it came ([at], in ms) and what went wrong. */
data class Loadable<T>(val value: T?, val at: Long?, val problem: Problem?)
