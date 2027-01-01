package me.undistracted.app

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import me.undistracted.design.Look

/** The look in use and the ways to change it. */
class LookSource(store: LookStore) {
    private val current = MutableStateFlow(store.read())
    private val phone = MutableStateFlow(false)

    val look: StateFlow<Look> = current.asStateFlow()

    /** True when this phone has a look of its own. */
    val own: StateFlow<Boolean> = phone.asStateFlow()

    /** [key] is `mode`, `cardStyle`, `accent` or `palette`. */
    suspend fun set(key: String, value: String) {
    }

    suspend fun setOwn(on: Boolean) {
    }
}
