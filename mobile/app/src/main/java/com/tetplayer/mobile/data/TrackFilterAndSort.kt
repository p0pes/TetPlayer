package com.tetplayer.mobile.data

/**
 * Filtragem e ordenação instantâneas dentro de playlists, álbuns e Biblioteca (Tópico 5).
 * Puro e sem efeitos colaterais para reutilização segura na UI e cobertura em testes JUnit.
 */
object TrackFilterAndSort {

    fun apply(
        tracks: List<MobileTrack>,
        query: String,
        sortOrder: TrackSortOrder,
        downloadedIds: Set<String> = emptySet(),
    ): List<MobileTrack> {
        val cleanQuery = query.trim().lowercase()
        val filtered = if (cleanQuery.isEmpty()) {
            tracks
        } else {
            tracks.filter { t ->
                t.title.lowercase().contains(cleanQuery) ||
                    t.artist.lowercase().contains(cleanQuery) ||
                    (t.album?.lowercase()?.contains(cleanQuery) == true)
            }
        }

        return when (sortOrder) {
            TrackSortOrder.DEFAULT -> filtered
            TrackSortOrder.TITLE_AZ -> filtered.sortedBy { it.title.lowercase() }
            TrackSortOrder.ARTIST -> filtered.sortedWith(
                compareBy<MobileTrack> { it.artist.lowercase() }.thenBy { it.title.lowercase() }
            )
            TrackSortOrder.DURATION -> filtered.sortedByDescending { it.durationSeconds ?: parseDurationToSeconds(it.duration) }
            TrackSortOrder.OFFLINE_FIRST -> filtered.sortedByDescending { it.id in downloadedIds }
        }
    }

    fun fastScrollLabel(track: MobileTrack, sortOrder: TrackSortOrder, index: Int): String {
        val source = when (sortOrder) {
            TrackSortOrder.ARTIST -> track.artist
            TrackSortOrder.TITLE_AZ -> track.title
            else -> return "#${index + 1}"
        }.trim()
        val ch = source.firstOrNull()?.uppercaseChar() ?: return "#"
        return if (ch.isLetter()) ch.toString() else "#"
    }

    private fun parseDurationToSeconds(raw: String?): Long {
        if (raw.isNullOrBlank()) return 0L
        val parts = raw.trim().split(':').mapNotNull { it.toLongOrNull() }
        return when (parts.size) {
            2 -> parts[0] * 60L + parts[1]
            3 -> parts[0] * 3600L + parts[1] * 60L + parts[2]
            else -> 0L
        }
    }
}
