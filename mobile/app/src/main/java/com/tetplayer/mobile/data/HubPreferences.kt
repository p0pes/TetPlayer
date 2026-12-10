package com.tetplayer.mobile.data

import android.content.Context
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class HubPreferences(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        "tetplayer_mobile_prefs",
        Context.MODE_PRIVATE
    )
    private val json = Json { ignoreUnknownKeys = true }

    fun loadSavedCredentials(): SavedHubCredentials? {
        val ip = prefs.getString(KEY_IP, null)?.trim().orEmpty()
        val token = prefs.getString(KEY_TOKEN, null)?.trim().orEmpty()
        val port = prefs.getInt(KEY_PORT, 45825)
        val hostName = prefs.getString(KEY_HOST_NAME, "TetPlayer PC").orEmpty()
        val themeOverride = prefs.getString(KEY_THEME_OVERRIDE, null)
        val aurora = prefs.getBoolean(KEY_AURORA_ENABLED, true)
        val motionCover = prefs.getBoolean(KEY_MOTION_COVER_ENABLED, true)

        if (ip.isEmpty() || token.isEmpty()) return null
        return SavedHubCredentials(
            hostName = hostName.ifEmpty { "TetPlayer PC" },
            ipAddress = ip,
            port = port,
            token = token,
            localThemeOverride = themeOverride,
            auroraEnabled = aurora,
            motionCoverEnabled = motionCover,
        )
    }

    fun saveConnection(hostName: String, ipAddress: String, port: Int, token: String) {
        prefs.edit()
            .putString(KEY_HOST_NAME, hostName.trim().ifEmpty { "TetPlayer PC" })
            .putString(KEY_IP, ipAddress.trim())
            .putInt(KEY_PORT, port)
            .putString(KEY_TOKEN, token.trim().uppercase())
            .apply()
    }

    fun clearSavedConnection() {
        prefs.edit()
            .remove(KEY_HOST_NAME)
            .remove(KEY_IP)
            .remove(KEY_PORT)
            .remove(KEY_TOKEN)
            .apply()
    }

    fun getThemeOverride(): String? = prefs.getString(KEY_THEME_OVERRIDE, null)

    fun setThemeOverride(themeId: String?) {
        prefs.edit().apply {
            if (themeId == null) remove(KEY_THEME_OVERRIDE)
            else putString(KEY_THEME_OVERRIDE, themeId)
        }.apply()
    }

    fun isAuroraEnabled(): Boolean = prefs.getBoolean(KEY_AURORA_ENABLED, true)

    fun setAuroraEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_AURORA_ENABLED, enabled).apply()
    }

    fun isMotionCoverEnabled(): Boolean = prefs.getBoolean(KEY_MOTION_COVER_ENABLED, true)

    fun setMotionCoverEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_MOTION_COVER_ENABLED, enabled).apply()
    }

    fun getBackdropStyle(): BackdropStyle =
        BackdropStyle.fromWire(prefs.getString(KEY_BACKDROP_STYLE, BackdropStyle.MESH_SHADER.wire))

    fun setBackdropStyle(style: BackdropStyle) {
        prefs.edit().putString(KEY_BACKDROP_STYLE, style.wire).apply()
    }

    fun isOledAbyssEnabled(): Boolean = prefs.getBoolean(KEY_OLED_ABYSS, false)

    fun setOledAbyssEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_OLED_ABYSS, enabled).apply()
    }

    fun getScrubberStyle(): ScrubberStyle =
        ScrubberStyle.fromWire(prefs.getString(KEY_SCRUBBER_STYLE, ScrubberStyle.SQUIGGLY.wire))

    fun setScrubberStyle(style: ScrubberStyle) {
        prefs.edit().putString(KEY_SCRUBBER_STYLE, style.wire).apply()
    }

    fun getCrossfadeSeconds(): Int = prefs.getInt(KEY_CROSSFADE_SECONDS, 0).coerceIn(0, 12)

    fun setCrossfadeSeconds(seconds: Int) {
        prefs.edit().putInt(KEY_CROSSFADE_SECONDS, seconds.coerceIn(0, 12)).apply()
    }

    fun getMiniPlayerQuickAction(): MiniPlayerQuickAction =
        MiniPlayerQuickAction.fromWire(prefs.getString(KEY_MINI_QUICK_ACTION, MiniPlayerQuickAction.SKIP_NEXT.wire))

    fun setMiniPlayerQuickAction(action: MiniPlayerQuickAction) {
        prefs.edit().putString(KEY_MINI_QUICK_ACTION, action.wire).apply()
    }

    fun isPortraitLocked(): Boolean = prefs.getBoolean(KEY_LOCK_PORTRAIT, true)

    fun setPortraitLocked(locked: Boolean) {
        prefs.edit().putBoolean(KEY_LOCK_PORTRAIT, locked).apply()
    }

    fun saveStandaloneQueueSnapshot(
        queue: List<MobileTrack>,
        currentIndex: Int,
        isShuffle: Boolean,
        repeatMode: String,
    ) {
        val capped = if (queue.size > 250) {
            val start = (currentIndex - 40).coerceAtLeast(0)
            val slice = queue.subList(start, (start + 250).coerceAtMost(queue.size))
            PersistedStandaloneQueue(
                queue = slice,
                currentQueueIndex = (currentIndex - start).coerceIn(0, (slice.lastIndex).coerceAtLeast(0)),
                isShuffle = isShuffle,
                repeatMode = repeatMode,
            )
        } else {
            PersistedStandaloneQueue(
                queue = queue,
                currentQueueIndex = currentIndex,
                isShuffle = isShuffle,
                repeatMode = repeatMode,
            )
        }
        runCatching {
            val encoded = json.encodeToString(capped)
            prefs.edit().putString(KEY_SAVED_QUEUE, encoded).apply()
        }
    }

    fun loadStandaloneQueueSnapshot(): PersistedStandaloneQueue? {
        val raw = prefs.getString(KEY_SAVED_QUEUE, null)?.takeIf { it.isNotBlank() } ?: return null
        return runCatching { json.decodeFromString<PersistedStandaloneQueue>(raw) }.getOrNull()
    }

    fun clearStandaloneQueueSnapshot() {
        prefs.edit().remove(KEY_SAVED_QUEUE).apply()
    }

    fun getRecentSearches(): List<String> {
        val raw = prefs.getString(KEY_RECENT_SEARCHES, null).orEmpty()
        if (raw.isBlank()) return emptyList()
        return raw.split('\n').map { it.trim() }.filter { it.isNotEmpty() }.take(10)
    }

    fun addRecentSearch(query: String): List<String> {
        val clean = query.trim().replace('\n', ' ')
        if (clean.isEmpty()) return getRecentSearches()
        val updated = buildList {
            add(clean)
            getRecentSearches().forEach { item ->
                if (!item.equals(clean, ignoreCase = true) && size < 10) {
                    add(item)
                }
            }
        }
        prefs.edit().putString(KEY_RECENT_SEARCHES, updated.joinToString("\n")).apply()
        return updated
    }

    fun removeRecentSearch(query: String): List<String> {
        val updated = getRecentSearches().filterNot { it.equals(query, ignoreCase = true) }
        prefs.edit().putString(KEY_RECENT_SEARCHES, updated.joinToString("\n")).apply()
        return updated
    }

    fun clearRecentSearches(): List<String> {
        prefs.edit().remove(KEY_RECENT_SEARCHES).apply()
        return emptyList()
    }

    companion object {
        private const val KEY_HOST_NAME = "hub_host_name"
        private const val KEY_IP = "hub_ip"
        private const val KEY_PORT = "hub_port"
        private const val KEY_TOKEN = "hub_token"
        private const val KEY_THEME_OVERRIDE = "local_theme_override"
        private const val KEY_AURORA_ENABLED = "aurora_enabled"
        private const val KEY_MOTION_COVER_ENABLED = "motion_cover_enabled"
        private const val KEY_BACKDROP_STYLE = "backdrop_style_v1"
        private const val KEY_OLED_ABYSS = "oled_abyss_v1"
        private const val KEY_SCRUBBER_STYLE = "scrubber_style_v1"
        private const val KEY_CROSSFADE_SECONDS = "crossfade_seconds_v1"
        private const val KEY_MINI_QUICK_ACTION = "mini_quick_action_v1"
        private const val KEY_LOCK_PORTRAIT = "lock_portrait_v1"
        private const val KEY_SAVED_QUEUE = "standalone_queue_v1"
        private const val KEY_RECENT_SEARCHES = "recent_searches_v1"
    }
}
