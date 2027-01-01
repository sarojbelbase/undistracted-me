package me.undistracted.data.secret

import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** With a key in memory: Robolectric has no Android Keystore. */
class SecretBoxTest {
    @get:Rule val folder = TemporaryFolder()

    private fun newKey(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    private var key: SecretKey? = null
    private val box by lazy {
        KeystoreSecretBox(folder.root) { create -> key ?: if (create) newKey().also { key = it } else null }
    }

    private fun file(name: String) = folder.root.resolve("secrets/$name")

    @Test
    fun keepsAndForgets() {
        assertNull(box.get("spotify"))
        assertTrue(box.put("spotify", "test-value"))
        assertEquals("test-value", box.get("spotify"))
        assertTrue(box.put("spotify", null))
        assertNull(box.get("spotify"))
    }

    @Test
    fun theFileDoesNotHoldTheValue() {
        box.put("spotify", "test-value")
        assertFalse(String(file("spotify").readBytes(), Charsets.ISO_8859_1).contains("test-value"))
    }

    @Test
    fun aLostKeyGivesNull() {
        box.put("spotify", "test-value")
        key = null
        assertNull(box.get("spotify"))
        key = newKey()
        assertNull(box.get("spotify"))
        assertTrue(box.put("spotify", "again"))
        assertEquals("again", box.get("spotify"))
    }

    @Test
    fun aBrokenOrMovedFileGivesNull() {
        box.put("spotify", "test-value")
        file("spotify").copyTo(file("google"))
        assertNull(box.get("google"))
        file("spotify").writeText("x")
        assertNull(box.get("spotify"))
    }

    @Test
    fun aKeystoreThatThrowsIsNoCrash() {
        val broken = KeystoreSecretBox(folder.root) { throw java.security.ProviderException() }
        assertNull(broken.get("spotify"))
        assertFalse(broken.put("spotify", "test-value"))
    }
}
