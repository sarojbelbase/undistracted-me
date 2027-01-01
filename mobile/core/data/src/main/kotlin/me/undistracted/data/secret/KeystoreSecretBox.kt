package me.undistracted.data.secret

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private const val STORE = "AndroidKeyStore"
private const val ALIAS = "um-secrets"
private const val CIPHER = "AES/GCM/NoPadding"
private const val IV_BYTES = 12
private const val TAG_BITS = 128

/** The Keystore key, made only when [create] and there is none. */
private fun keystoreKey(create: Boolean): SecretKey? {
    val store = KeyStore.getInstance(STORE).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    if (!create) return null
    val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
    val spec = KeyGenParameterSpec.Builder(ALIAS, purposes)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
        init(spec)
        generateKey()
    }
}

/**
 * One AES-GCM file per name in [dir], which must never be backed up. The name is
 * bound to the file, so one secret can not stand in for another.
 */
class KeystoreSecretBox(
    dir: File,
    private val key: (create: Boolean) -> SecretKey? = ::keystoreKey,
) : SecretBox {
    constructor(context: Context) : this(context.noBackupFilesDir)

    private val folder = File(dir, "secrets")

    // The Keystore of some phones throws runtime exceptions: any failure is a lost secret.
    @Synchronized
    override fun put(name: String, value: String?): Boolean {
        val file = File(folder, name)
        if (value == null) return !file.exists() || file.delete()
        return runCatching {
            val cipher = Cipher.getInstance(CIPHER)
            cipher.init(Cipher.ENCRYPT_MODE, checkNotNull(key(true)))
            cipher.updateAAD(name.toByteArray())
            val bytes = cipher.iv + cipher.doFinal(value.toByteArray())
            folder.mkdirs()
            val next = File(folder, "$name.new")
            next.writeBytes(bytes)
            next.renameTo(file)
        }.getOrDefault(false)
    }

    @Synchronized
    override fun get(name: String): String? = runCatching {
        val bytes = File(folder, name).takeIf { it.exists() }?.readBytes() ?: return null
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.DECRYPT_MODE, key(false) ?: return null, GCMParameterSpec(TAG_BITS, bytes, 0, IV_BYTES))
        cipher.updateAAD(name.toByteArray())
        String(cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES))
    }.getOrNull()
}
