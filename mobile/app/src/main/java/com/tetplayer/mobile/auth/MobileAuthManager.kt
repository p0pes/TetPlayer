package com.tetplayer.mobile.auth

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.WebStorage
import com.tetplayer.mobile.data.MobileAuthStatus
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Serializable
data class InternalAuthSession(
    val isAuthenticated: Boolean = false,
    val cookieHeader: String = "",
    val sapisid: String? = null,
    val authUser: String = "0",
    val userName: String? = null,
    val email: String? = null,
    val avatarUrl: String? = null,
) {
    fun toPublicStatus(): MobileAuthStatus = MobileAuthStatus(
        isAuthenticated = isAuthenticated && cookieHeader.isNotBlank(),
        userName = userName,
        email = email,
        avatarUrl = avatarUrl,
    )
}

object AuthCookieUtils {
    private val RELEVANT_COOKIES = setOf(
        "SAPISID",
        "__Secure-1PAPISID",
        "__Secure-3PAPISID",
        "APISID",
        "SSID",
        "HSID",
        "SID",
        "__Secure-1PSID",
        "__Secure-3PSID",
        "LOGIN_INFO",
        "VISITOR_INFO1_LIVE",
        "VISITOR_PRIVACY_METADATA",
        "YSC",
        "PREF",
        "wide",
        "SIDCC",
        "__Secure-1PSIDCC",
        "__Secure-3PSIDCC",
        "__Secure-1PSIDTS",
        "__Secure-3PSIDTS",
        "__Secure-ROLLOUT_TOKEN",
        "__Secure-OSID",
        "SOCS",
        "CONSENT",
        "DEVICE_INFO",
        "GPS",
    )

    fun isRelevantYouTubeCookie(name: String): Boolean = name in RELEVANT_COOKIES

    fun isValidCookieVal(v: String): Boolean =
        v.isNotEmpty() && v.all { ch -> ch.code in 0x20..0x7E && ch != ';' }

    fun sanitizeCookieHeader(rawCookieString: String): Pair<String, String?> {
        var foundSapisid: String? = null
        val kept = ArrayList<String>()

        for (segment in rawCookieString.split(';')) {
            val trimmed = segment.trim()
            val eqIdx = trimmed.indexOf('=')
            if (eqIdx <= 0) continue
            val k = trimmed.substring(0, eqIdx).trim()
            val v = trimmed.substring(eqIdx + 1).trim()
            if (!isRelevantYouTubeCookie(k) || !isValidCookieVal(v)) continue
            kept.add("$k=$v")
            if (k == "SAPISID" || (foundSapisid == null && k == "__Secure-3PAPISID")) {
                foundSapisid = v
            }
        }
        return kept.joinToString("; ") to foundSapisid
    }

    fun generateSapisidHash(
        sapisid: String,
        origin: String = "https://music.youtube.com",
        epochSeconds: Long = System.currentTimeMillis() / 1000L,
    ): String {
        val input = "$epochSeconds $sapisid $origin"
        val digest = MessageDigest.getInstance("SHA-1").digest(input.toByteArray(Charsets.UTF_8))
        val hex = digest.joinToString("") { "%02x".format(it) }
        return "SAPISIDHASH ${epochSeconds}_$hex"
    }
}

class MobileAuthManager(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        "tetplayer_secure_auth",
        Context.MODE_PRIVATE
    )
    private val json = Json { ignoreUnknownKeys = true }

    @Volatile
    private var currentSession: InternalAuthSession = loadEncryptedSession()

    private val _authStatus = MutableStateFlow(currentSession.toPublicStatus())
    val authStatus: StateFlow<MobileAuthStatus> = _authStatus.asStateFlow()

    fun getInternalSession(): InternalAuthSession = currentSession

    fun saveSessionFromRawCookies(
        rawCookies: String,
        userName: String? = null,
        email: String? = null,
        avatarUrl: String? = null,
    ): Boolean {
        val (cleanCookieHeader, sapisid) = AuthCookieUtils.sanitizeCookieHeader(rawCookies)
        if (cleanCookieHeader.isBlank() || sapisid.isNullOrBlank()) {
            return false
        }
        val session = InternalAuthSession(
            isAuthenticated = true,
            cookieHeader = cleanCookieHeader,
            sapisid = sapisid,
            authUser = "0",
            userName = userName ?: currentSession.userName,
            email = email ?: currentSession.email,
            avatarUrl = avatarUrl ?: currentSession.avatarUrl,
        )
        persistEncryptedSession(session)
        currentSession = session
        _authStatus.value = session.toPublicStatus()
        return true
    }

    fun updateProfileInfo(userName: String?, email: String?, avatarUrl: String?) {
        if (!currentSession.isAuthenticated) return
        val updated = currentSession.copy(
            userName = userName ?: currentSession.userName,
            email = email ?: currentSession.email,
            avatarUrl = avatarUrl ?: currentSession.avatarUrl,
        )
        persistEncryptedSession(updated)
        currentSession = updated
        _authStatus.value = updated.toPublicStatus()
    }

    fun logout() {
        currentSession = InternalAuthSession()
        prefs.edit().remove(KEY_ENCRYPTED_SESSION).apply()
        _authStatus.value = MobileAuthStatus()
        try {
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
            WebStorage.getInstance().deleteAllData()
        } catch (_: Exception) {
            // ignore
        }
    }

    private fun getOrCreateSecretKey(): SecretKey? {
        return try {
            val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            val existing = (ks.getEntry(KEYSTORE_ALIAS, null) as? KeyStore.SecretKeyEntry)?.secretKey
            if (existing != null) return existing

            val keyGen = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                ANDROID_KEYSTORE
            )
            val spec = KeyGenParameterSpec.Builder(
                KEYSTORE_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            keyGen.init(spec)
            keyGen.generateKey()
        } catch (_: Exception) {
            null
        }
    }

    private fun persistEncryptedSession(session: InternalAuthSession) {
        val secretKey = getOrCreateSecretKey() ?: return
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, secretKey)
            val iv = cipher.iv
            val plainBytes = json.encodeToString(session).toByteArray(Charsets.UTF_8)
            val cipherBytes = cipher.doFinal(plainBytes)

            val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
            val ctB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
            prefs.edit().putString(KEY_ENCRYPTED_SESSION, "$ivB64:$ctB64").apply()
        } catch (_: Exception) {
            // ignore
        }
    }

    private fun loadEncryptedSession(): InternalAuthSession {
        val raw = prefs.getString(KEY_ENCRYPTED_SESSION, null) ?: return InternalAuthSession()
        val parts = raw.split(':')
        if (parts.size != 2) return InternalAuthSession()
        val secretKey = getOrCreateSecretKey() ?: return InternalAuthSession()
        return try {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
            val plain = String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
            json.decodeFromString<InternalAuthSession>(plain)
        } catch (_: Exception) {
            prefs.edit().remove(KEY_ENCRYPTED_SESSION).apply()
            InternalAuthSession()
        }
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "tetplayer_google_auth_aes_key"
        private const val KEY_ENCRYPTED_SESSION = "enc_google_session_v1"
    }
}
