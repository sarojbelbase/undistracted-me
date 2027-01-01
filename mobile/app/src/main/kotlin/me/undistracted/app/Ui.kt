package me.undistracted.app

import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.design.ui.UmLoad
import me.undistracted.design.ui.UmProblem

fun Problem.toUi(): UmProblem? = when (this) {
    Problem.Offline -> UmProblem.Offline
    Problem.SignedOut -> UmProblem.SignedOut
    Problem.NoScope -> UmProblem.NoScope
    Problem.Full -> UmProblem.Full
    Problem.Newer -> UmProblem.Newer
    Problem.Failed -> UmProblem.Failed
    // Old sync files are shown on the sync screen, not over records.
    Problem.LegacyOnly -> null
}

fun <T> Loadable<T>.toUi(): UmLoad<T> = UmLoad(value, at, problem?.toUi())
