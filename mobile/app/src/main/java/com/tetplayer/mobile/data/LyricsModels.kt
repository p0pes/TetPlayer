package com.tetplayer.mobile.data

import androidx.compose.runtime.Immutable
import kotlinx.serialization.Serializable

@Serializable
data class LyricsResponseDto(
    val synced: String? = null,
    val plain: String? = null,
    val source: String = "",
)

@Immutable
data class LyricLine(
    val timeMs: Long,
    val text: String,
)

@Immutable
sealed interface MobileLyricsUiState {
    data object Idle : MobileLyricsUiState
    data object Loading : MobileLyricsUiState
    data object Empty : MobileLyricsUiState

    @Immutable
    data class Error(val message: String) : MobileLyricsUiState

    @Immutable
    data class Loaded(
        val trackId: String,
        val syncedLines: List<LyricLine>,
        val plainText: String?,
        val source: String,
    ) : MobileLyricsUiState
}

object LyricsParser {
    private val TIMESTAMP_REGEX = Regex("""\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?]""")

    fun parseLrc(rawSynced: String?): List<LyricLine> {
        if (rawSynced.isNullOrBlank()) return emptyList()
        val result = ArrayList<LyricLine>()

        for (rawLine in rawSynced.lineSequence()) {
            val matches = TIMESTAMP_REGEX.findAll(rawLine).toList()
            if (matches.isEmpty()) continue

            val textStart = matches.last().range.last + 1
            val lyricText = if (textStart < rawLine.length) {
                rawLine.substring(textStart).trim()
            } else {
                ""
            }
            // Ignora linhas completamente vazias de espaçamento instrumental redundante
            if (lyricText.isEmpty()) continue

            for (match in matches) {
                val mins = match.groupValues[1].toLongOrNull() ?: continue
                val secs = match.groupValues[2].toLongOrNull() ?: continue
                val fracStr = match.groupValues[3]
                val millis = when (fracStr.length) {
                    0 -> 0L
                    1 -> (fracStr.toLongOrNull() ?: 0L) * 100L
                    2 -> (fracStr.toLongOrNull() ?: 0L) * 10L
                    else -> fracStr.take(3).toLongOrNull() ?: 0L
                }
                val totalMs = (mins * 60_000L) + (secs * 1_000L) + millis
                result.add(LyricLine(timeMs = totalMs, text = lyricText))
            }
        }

        result.sortBy { it.timeMs }
        return result
    }

    /**
     * Busca binária O(log N) para encontrar a linha ativa sem custo de CPU em 60/120 FPS.
     */
    fun findActiveLineIndex(lines: List<LyricLine>, positionMs: Long): Int {
        if (lines.isEmpty() || positionMs < lines.first().timeMs) return -1
        var low = 0
        var high = lines.lastIndex
        var ans = -1
        while (low <= high) {
            val mid = (low + high) ushr 1
            if (lines[mid].timeMs <= positionMs + 120L) {
                ans = mid
                low = mid + 1
            } else {
                high = mid - 1
            }
        }
        return ans
    }
}
