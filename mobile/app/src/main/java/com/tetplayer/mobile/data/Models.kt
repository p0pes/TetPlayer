package com.tetplayer.mobile.data

import androidx.compose.runtime.Immutable
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Immutable
@Serializable
data class MobileTrack(
    val id: String,
    val title: String,
    val artist: String,
    @SerialName("artist_id") val artistId: String? = null,
    val album: String? = null,
    @SerialName("album_id") val albumId: String? = null,
    val duration: String? = null,
    @SerialName("duration_seconds") val durationSeconds: Long? = null,
    @SerialName("artwork_url") val artworkUrl: String? = null,
    @SerialName("set_video_id") val setVideoId: String? = null,
) {
    fun highResArtworkUrl(): String? {
        val raw = artworkUrl?.trim().orEmpty()
        if (raw.isNotEmpty()) {
            return raw
                .replace(Regex("=w\\d+-h\\d+[^&\\s]*"), "=w544-h544-l90-rj")
                .replace("http://", "https://")
        }
        return if (id.isNotBlank()) "https://i.ytimg.com/vi/$id/hqdefault.jpg" else null
    }

    /**
     * Versão leve (=w180-h180) para miniaturas de 48dp em listas e MiniPlayer,
     * reduzindo em ~9x o custo de decodificação de bitmap durante rolagem 120 FPS.
     */
    fun thumbnailArtworkUrl(): String? {
        val raw = artworkUrl?.trim().orEmpty()
        if (raw.isNotEmpty()) {
            return raw
                .replace(Regex("=w\\d+-h\\d+[^&\\s]*"), "=w180-h180-l90-rj")
                .replace("http://", "https://")
        }
        return if (id.isNotBlank()) "https://i.ytimg.com/vi/$id/mqdefault.jpg" else null
    }
}

@Immutable
data class SleepTimerState(
    val isActive: Boolean = false,
    val endOfTrack: Boolean = false,
    val remainingSeconds: Int = 0,
    val totalMinutes: Int = 0,
) {
    fun shortLabel(): String = when {
        !isActive -> "Desativado"
        endOfTrack -> "Fim da faixa"
        remainingSeconds >= 60 -> {
            val mins = (remainingSeconds + 59) / 60
            "${mins}m"
        }
        else -> "${remainingSeconds}s"
    }
}

@Immutable
@Serializable
data class MobilePlaylist(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val artworkUrl: String? = null,
    val trackCount: String? = null,
)

@Immutable
@Serializable
data class MobileAlbum(
    val id: String,
    val title: String,
    val artist: String,
    val artistId: String? = null,
    val year: String? = null,
    val artworkUrl: String? = null,
    val albumType: String? = null,
)

@Immutable
data class MobileAlbumDetail(
    val id: String,
    val title: String,
    val artist: String,
    val artistId: String? = null,
    val year: String? = null,
    val artworkUrl: String? = null,
    val albumType: String? = null,
    val description: String? = null,
    val tracks: List<MobileTrack> = emptyList(),
)

@Immutable
data class MobileArtistDetail(
    val id: String,
    val name: String,
    val description: String? = null,
    val subscribers: String? = null,
    val monthlyListeners: String? = null,
    val artworkUrl: String? = null,
    val tracks: List<MobileTrack> = emptyList(),
    val albums: List<MobileAlbum> = emptyList(),
)

@Immutable
data class MobileStreamInfo(
    val videoId: String,
    val title: String,
    val artist: String,
    val artworkUrl: String? = null,
    val streamUrl: String,
    val durationSeconds: Long? = null,
    val bitrate: Long? = null,
    val mimeType: String? = null,
    val loudnessDb: Double? = null,
)

@Immutable
@Serializable
data class DownloadedTrackRecord(
    val videoId: String,
    val title: String,
    val artist: String,
    val album: String? = null,
    val artworkUrl: String? = null,
    val durationSeconds: Long? = null,
    val fileName: String,
    val fileSizeBytes: Long,
    val mimeType: String,
    val downloadedAtEpochSec: Long,
) {
    fun toMobileTrack(): MobileTrack = MobileTrack(
        id = videoId,
        title = title,
        artist = artist,
        album = album,
        durationSeconds = durationSeconds,
        artworkUrl = artworkUrl,
    )
}

@Immutable
data class MobileAuthStatus(
    val isAuthenticated: Boolean = false,
    val userName: String? = null,
    val email: String? = null,
    val avatarUrl: String? = null,
)

enum class PlaybackMode {
    STANDALONE,
    PC_HUB,
}

enum class MobileNavTab {
    HOME,
    SEARCH,
    LIBRARY,
    PC_SYNC,
}

enum class OutputRoute {
    LOCAL_PC,
    MOBILE_PHONE;

    companion object {
        fun fromWire(raw: String?): OutputRoute =
            if (raw == "MOBILE_PHONE") MOBILE_PHONE else LOCAL_PC
    }
}

enum class ConnectionStatus {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    RECONNECTING,
    AUTH_FAILED,
}

enum class BackdropStyle(val wire: String, val label: String) {
    MESH_SHADER("mesh", "Malha Viva"),
    ARTWORK_BLUR("blur", "Blur da Capa"),
    AURORA("aurora", "Aurora"),
    MINIMAL("minimal", "Minimalista");

    companion object {
        fun fromWire(raw: String?): BackdropStyle =
            entries.firstOrNull { it.wire == raw } ?: MESH_SHADER
    }
}

enum class ScrubberStyle(val wire: String, val label: String) {
    SQUIGGLY("squiggly", "Onda Orgânica"),
    THIN("thin", "Ultra-Fino");

    companion object {
        fun fromWire(raw: String?): ScrubberStyle =
            entries.firstOrNull { it.wire == raw } ?: SQUIGGLY
    }
}

enum class MiniPlayerQuickAction(val wire: String, val label: String) {
    SKIP_NEXT("next", "Próxima faixa"),
    LIKE("like", "Curtir música");

    companion object {
        fun fromWire(raw: String?): MiniPlayerQuickAction =
            entries.firstOrNull { it.wire == raw } ?: SKIP_NEXT
    }
}

enum class TrackSortOrder(val label: String) {
    DEFAULT("Padrão"),
    TITLE_AZ("A–Z"),
    ARTIST("Artista"),
    DURATION("Duração"),
    OFFLINE_FIRST("Offline"),
}

@Immutable
data class ToastNotification(
    val id: Long = System.nanoTime(),
    val message: String,
    val undoLabel: String? = null,
)

@Serializable
data class PersistedStandaloneQueue(
    val queue: List<MobileTrack> = emptyList(),
    val currentQueueIndex: Int = -1,
    val isShuffle: Boolean = false,
    val repeatMode: String = "off",
)

@Immutable
data class DiscoveredHub(
    val hostName: String,
    val ipAddress: String,
    val port: Int,
    val source: String,
) {
    val key: String get() = "$ipAddress:$port"
}

@Immutable
data class SavedHubCredentials(
    val hostName: String,
    val ipAddress: String,
    val port: Int,
    val token: String,
    val localThemeOverride: String? = null,
    val auroraEnabled: Boolean = true,
    val motionCoverEnabled: Boolean = true,
)

@Immutable
data class PlayerUiState(
    val playbackMode: PlaybackMode = PlaybackMode.STANDALONE,
    val connectionStatus: ConnectionStatus = ConnectionStatus.DISCONNECTED,
    val connectionError: String? = null,
    val streamErrorMessage: String? = null,
    val connectedHubName: String? = null,
    val connectedHubAddress: String? = null,
    val latencyMs: Long? = null,
    val isBluetoothAudioActive: Boolean = false,
    val bluetoothDeviceName: String? = null,
    val currentTrack: MobileTrack? = null,
    val queue: List<MobileTrack> = emptyList(),
    val currentQueueIndex: Int = -1,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val durationMs: Long = 0L,
    val volume: Float = 1.0f,
    val isMuted: Boolean = false,
    val isShuffle: Boolean = false,
    val repeatMode: String = "off",
    val isAutoplayRadio: Boolean = true,
    val hubAccentTheme: String = "ruby",
    val localThemeOverride: String? = null,
    val auroraEnabled: Boolean = true,
    val motionCoverEnabled: Boolean = true,
    val backdropStyle: BackdropStyle = BackdropStyle.MESH_SHADER,
    val oledAbyssEnabled: Boolean = false,
    val scrubberStyle: ScrubberStyle = ScrubberStyle.SQUIGGLY,
    val crossfadeSeconds: Int = 0,
    val miniPlayerQuickAction: MiniPlayerQuickAction = MiniPlayerQuickAction.SKIP_NEXT,
    val lockPortraitOrientation: Boolean = true,
    val lastSkipDirection: Int = 1,
    val prebufferedTrackId: String? = null,
    val outputRoute: OutputRoute = OutputRoute.LOCAL_PC,
) {
    val effectiveThemeId: String
        get() = localThemeOverride ?: hubAccentTheme
}
