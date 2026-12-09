package com.tetplayer.mobile.data

import kotlin.random.Random

/**
 * Motor de Shuffle Verdadeiro sem "Lazy Queue":
 * - Aplica Fisher-Yates sobre toda a coleção (nunca recorta às 25–50 primeiras faixas).
 * - Empurra faixas tocadas muito recentemente na sessão para o terço final da fila.
 * - Aplica espaçamento guloso anti-repetição de artista consecutivo quando há diversidade.
 */
object SmartShuffle {

    /**
     * Embaralha toda a lista [tracks]. Se [anchorTrack] for fornecida, mantém-na na posição 0
     * e embaralha o restante evitando repetir o mesmo artista logo em seguida.
     */
    fun shuffle(
        tracks: List<MobileTrack>,
        anchorTrack: MobileTrack? = null,
        recentlyPlayedIds: Set<String> = emptySet(),
        random: Random = Random.Default,
    ): List<MobileTrack> {
        if (tracks.size <= 1) return tracks

        val pool = if (anchorTrack != null) {
            tracks.filterNot { it.id == anchorTrack.id }
        } else {
            tracks
        }

        if (pool.isEmpty()) {
            return if (anchorTrack != null) listOf(anchorTrack) else tracks
        }

        // Separa faixas frescas das tocadas recentemente na sessão (só se houver variedade suficiente)
        val fresh = ArrayList<MobileTrack>(pool.size)
        val recent = ArrayList<MobileTrack>()
        if (recentlyPlayedIds.isNotEmpty() && pool.size > 4) {
            for (item in pool) {
                if (item.id in recentlyPlayedIds) recent.add(item) else fresh.add(item)
            }
        } else {
            fresh.addAll(pool)
        }

        fisherYatesInPlace(fresh, random)
        fisherYatesInPlace(recent, random)

        val combined = ArrayList<MobileTrack>(pool.size)
        combined.addAll(fresh)
        combined.addAll(recent)

        val spaced = reduceConsecutiveSameArtist(
            items = combined,
            leadingArtist = anchorTrack?.normalizedArtistKey(),
        )

        return if (anchorTrack != null) {
            buildList(spaced.size + 1) {
                add(anchorTrack)
                addAll(spaced)
            }
        } else {
            spaced
        }
    }

    private fun fisherYatesInPlace(list: MutableList<MobileTrack>, random: Random) {
        for (i in list.lastIndex downTo 1) {
            val j = random.nextInt(i + 1)
            if (i != j) {
                val tmp = list[i]
                list[i] = list[j]
                list[j] = tmp
            }
        }
    }

    private fun reduceConsecutiveSameArtist(
        items: MutableList<MobileTrack>,
        leadingArtist: String?,
    ): List<MobileTrack> {
        if (items.size <= 2) return items

        var prevArtist = leadingArtist
        for (i in items.indices) {
            val currentArtist = items[i].normalizedArtistKey()
            if (prevArtist != null && currentArtist.isNotEmpty() && currentArtist == prevArtist) {
                // Procura o próximo candidato com artista diferente (priorizando janela próxima para manter frescor)
                var swapIdx = -1
                for (j in (i + 1) until items.size) {
                    val candidateArtist = items[j].normalizedArtistKey()
                    if (candidateArtist != prevArtist) {
                        swapIdx = j
                        break
                    }
                }
                if (swapIdx > i) {
                    val tmp = items[i]
                    items[i] = items[swapIdx]
                    items[swapIdx] = tmp
                }
            }
            prevArtist = items[i].normalizedArtistKey()
        }
        return items
    }

    private fun MobileTrack.normalizedArtistKey(): String =
        artist.trim().lowercase().substringBefore(',').substringBefore('&').trim()
}
