package me.undistracted.data.secret

/** Small secrets that must stay on this phone, as the Spotify tokens. */
interface SecretBox {
    /** False when it could not be kept. A null [value] forgets it. */
    fun put(name: String, value: String?): Boolean

    /** Null when there is none or it can not be read any more: sign in again. */
    fun get(name: String): String?
}
