package me.undistracted.sync

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Test

class SmokeTest {
    @Test
    fun readsJson() {
        assertEquals(2, Json.parseToJsonElement("[1,2]").jsonArray.size)
    }
}
