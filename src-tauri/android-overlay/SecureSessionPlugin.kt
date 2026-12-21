// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Activity
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Log
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * One secret, encrypted with an AES-256-GCM key that never leaves the Android Keystore.
 *
 * The file is a format version, the 12-byte IV and the ciphertext. It lives outside Android's
 * backups: the key cannot be restored on another phone, so a copy of the file is useless there.
 */
class SessionVault(directory: File) {
    private val file = AtomicFile(File(directory, "matrix-session"))

    private fun keyStore(): KeyStore = KeyStore.getInstance(PROVIDER).apply { load(null) }

    private fun newKey(): SecretKey =
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).apply {
            init(
                KeyGenParameterSpec.Builder(
                    ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build()
            )
        }.generateKey()

    /** The stored secret, or null when none was saved. Failures throw and delete nothing. */
    fun load(): String? {
        if (!file.baseFile.exists()) return null
        val stored = file.readFully()
        if (stored.size <= HEADER || stored[0] != VERSION) {
            throw GeneralSecurityException("Unknown session format")
        }
        val key = keyStore().getKey(ALIAS, null) ?: throw GeneralSecurityException("Missing key")
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, stored, 1, IV_SIZE))
        return String(cipher.doFinal(stored, HEADER, stored.size - HEADER), Charsets.UTF_8)
    }

    /**
     * Replaces the stored secret. A key the Keystore no longer accepts is replaced once: what
     * it encrypted is being overwritten anyway.
     */
    fun save(secret: String) {
        val bytes = secret.toByteArray(Charsets.UTF_8)
        val sealed = try {
            seal(keyStore().getKey(ALIAS, null) as? SecretKey ?: newKey(), bytes)
        } catch (e: GeneralSecurityException) {
            seal(newKey(), bytes)
        }
        val output = file.startWrite()
        try {
            output.write(sealed)
        } catch (e: Exception) {
            file.failWrite(output)
            throw e
        }
        file.finishWrite(output)
    }

    private fun seal(key: SecretKey, bytes: ByteArray): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        check(cipher.iv.size == IV_SIZE)
        return byteArrayOf(VERSION) + cipher.iv + cipher.doFinal(bytes)
    }

    /** Removes the file first: without it the key opens nothing. */
    fun clear() {
        file.delete()
        check(!file.baseFile.exists())
        keyStore().run { if (containsAlias(ALIAS)) deleteEntry(ALIAS) }
    }

    private companion object {
        const val PROVIDER = "AndroidKeyStore"
        const val ALIAS = "rimpo.matrix-session"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val VERSION: Byte = 1
        const val IV_SIZE = 12
        const val HEADER = 1 + IV_SIZE
    }
}

/** Called from src/session/android.rs, never from the page. */
@TauriPlugin
class SecureSessionPlugin(activity: Activity) : Plugin(activity) {
    private val vault = SessionVault(activity.noBackupFilesDir)
    // The Keystore can take a while; keep it off the main thread, one operation at a time.
    private val executor = Executors.newSingleThreadExecutor()

    @Command
    fun load(invoke: Invoke) = run(invoke) {
        JSObject().apply { put("session", vault.load()) }
    }

    @Command
    fun save(invoke: Invoke) = run(invoke) {
        vault.save(invoke.getArgs().getString("session"))
        null
    }

    @Command
    fun clear(invoke: Invoke) = run(invoke) {
        vault.clear()
        null
    }

    private fun run(invoke: Invoke, operation: () -> JSObject?) {
        executor.execute {
            try {
                val result = operation()
                if (result == null) invoke.resolve() else invoke.resolve(result)
            } catch (e: Exception) {
                // The class only: a message could quote what was being stored.
                Log.w("rimpo", "Secure session ${invoke.command} failed: ${e.javaClass.simpleName}")
                invoke.reject("unavailable")
            }
        }
    }
}
