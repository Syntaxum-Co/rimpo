// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.GeneralSecurityException
import java.security.KeyStore
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** The vault with the device's real Keystore. A new SessionVault stands for a new start of the app. */
@RunWith(AndroidJUnit4::class)
class SessionVaultTest {
    private val directory: File =
        InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir
    private val file = File(directory, "matrix-session")
    private val secret = """{"accessToken":"syt_secret_ação","userId":"@alice:example"}"""

    private fun vault() = SessionVault(directory)
    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    @Before
    @After
    fun empty() = vault().clear()

    @Test
    fun keepsTheSessionAcrossStartsAndClearsIt() {
        assertNull(vault().load())
        vault().save("first")
        vault().save(secret)
        assertEquals(secret, vault().load())
        vault().clear()
        assertNull(vault().load())
        assertFalse(file.exists())
        assertFalse(keyStore().containsAlias("rimpo.matrix-session"))
    }

    @Test
    fun theFileHoldsNothingReadableAndTheKeyCannotBeTaken() {
        vault().save(secret)
        val first = file.readBytes()
        val text = String(first, Charsets.ISO_8859_1)
        assertFalse(text.contains("syt_") || text.contains("alice"))
        assertNull(keyStore().getKey("rimpo.matrix-session", null).encoded)
        // The same session never encrypts to the same bytes twice.
        vault().save(secret)
        assertFalse(first.contentEquals(file.readBytes()))
    }

    @Test
    fun aChangedFileOrALostKeyIsAnErrorUntilTheNextSignIn() {
        vault().save(secret)
        file.writeBytes(file.readBytes().also { it[it.size - 1] = (it.last() + 1).toByte() })
        assertThrows(GeneralSecurityException::class.java) { vault().load() }
        assertTrue(file.exists())

        vault().save(secret)
        keyStore().deleteEntry("rimpo.matrix-session")
        assertThrows(GeneralSecurityException::class.java) { vault().load() }
        vault().save(secret)
        assertEquals(secret, vault().load())
    }
}
