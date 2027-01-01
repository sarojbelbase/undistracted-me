package me.undistracted.design

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.model.look.cleanLook
import me.undistracted.model.look.paletteIdOf
import me.undistracted.model.look.styleOf
import me.undistracted.model.shared.Shared

/** Widget style, mode ("light", "dark" or "auto"), accent and palette. */
data class Look(val cardStyle: String, val mode: String, val accent: String, val palette: String) {
    /** The same look with names that exist. An unknown accent is the first one, as in the extension. */
    fun clean() = Look(
        cardStyle = styleOf(cardStyle),
        mode = mode,
        accent = if (Shared.accents.any { it.name == accent }) accent else Shared.accents.first().name,
        palette = paletteIdOf(palette),
    )

    companion object {
        /** The look of stored settings. What is missing is the extension's default. */
        fun of(settings: JsonObject?): Look {
            val stored = cleanLook(settings)
            fun value(key: String) =
                ((stored?.get(key) ?: Shared.defaults.app.getValue(key)) as? JsonPrimitive)?.content.orEmpty()
            return Look(value("cardStyle"), value("mode"), value("accent"), value("palette")).clean()
        }
    }
}
