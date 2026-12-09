package com.tetplayer.mobile

import com.tetplayer.mobile.auth.AuthCookieUtils
import com.tetplayer.mobile.data.BackdropStyle
import com.tetplayer.mobile.data.LyricsParser
import com.tetplayer.mobile.data.MiniPlayerQuickAction
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.OutputRoute
import com.tetplayer.mobile.data.ScrubberStyle
import com.tetplayer.mobile.data.SleepTimerState
import com.tetplayer.mobile.data.SmartShuffle
import com.tetplayer.mobile.data.TrackFilterAndSort
import com.tetplayer.mobile.data.TrackSortOrder
import com.tetplayer.mobile.data.VideoIdValidator
import com.tetplayer.mobile.network.InnerTubeClient
import com.tetplayer.mobile.network.PairingUriParser
import com.tetplayer.mobile.ui.components.AdaptiveScrimCalculator
import com.tetplayer.mobile.ui.components.formatDurationMs
import com.tetplayer.mobile.ui.theme.TetThemePalettes
import kotlinx.serialization.json.Json
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PairingAndModelsTest {

    @Test
    fun `deve aceitar apenas hosts de rede local RFC1918, localhost e mDNS`() {
        assertTrue(PairingUriParser.isAllowedLanHost("192.168.1.42"))
        assertTrue(PairingUriParser.isAllowedLanHost("10.0.2.2"))
        assertTrue(PairingUriParser.isAllowedLanHost("172.16.0.10"))
        assertTrue(PairingUriParser.isAllowedLanHost("127.0.0.1"))
        assertTrue(PairingUriParser.isAllowedLanHost("TetPlayer-PC.local"))

        assertFalse(PairingUriParser.isAllowedLanHost("8.8.8.8"))
        assertFalse(PairingUriParser.isAllowedLanHost("example.com"))
        assertFalse(PairingUriParser.isAllowedLanHost(""))
    }

    @Test
    fun `deve fazer parse correto da URI tetplayer gerada no QR Code`() {
        val uri = "tetplayer://connect?host=192.168.0.15&port=45825&token=k7m4p9&name=Meu%20PC"
        val parsed = PairingUriParser.parse(uri)

        assertNotNull(parsed)
        assertEquals("192.168.0.15", parsed!!.host)
        assertEquals(45825, parsed.port)
        assertEquals("K7M4P9", parsed.token)
        assertEquals("Meu PC", parsed.hostName)
    }

    @Test
    fun `deve rejeitar URI apontando para IP publico externo`() {
        val maliciousUri = "tetplayer://connect?host=93.184.216.34&port=45825&token=K7M4P9&name=Fake"
        assertNull(PairingUriParser.parse(maliciousUri))
    }

    @Test
    fun `deve fazer upgrade de qualidade da capa da faixa`() {
        val track = MobileTrack(
            id = "dQw4w9WgXcQ",
            title = "Teste",
            artist = "Artista",
            artworkUrl = "http://lh3.googleusercontent.com/abc=w120-h120-l90-rj",
        )
        assertEquals(
            "https://lh3.googleusercontent.com/abc=w544-h544-l90-rj",
            track.highResArtworkUrl()
        )
        assertEquals(
            "https://lh3.googleusercontent.com/abc=w180-h180-l90-rj",
            track.thumbnailArtworkUrl()
        )
    }

    @Test
    fun `deve formatar corretamente os estados do SleepTimerState`() {
        assertEquals("Desativado", SleepTimerState().shortLabel())
        assertEquals("Fim da faixa", SleepTimerState(isActive = true, endOfTrack = true).shortLabel())
        assertEquals("15m", SleepTimerState(isActive = true, remainingSeconds = 900, totalMinutes = 15).shortLabel())
        assertEquals("45s", SleepTimerState(isActive = true, remainingSeconds = 45, totalMinutes = 15).shortLabel())
    }

    @Test
    fun `deve resolver todos os temas do Desktop e formatar duracao`() {
        assertEquals("ruby", TetThemePalettes.resolve("ruby").id)
        assertEquals("lime", TetThemePalettes.resolve("monochrome").id)
        assertEquals(OutputRoute.MOBILE_PHONE, OutputRoute.fromWire("MOBILE_PHONE"))
        assertEquals(OutputRoute.LOCAL_PC, OutputRoute.fromWire("LOCAL_PC"))
        assertEquals("3:05", formatDurationMs(185_000L))
    }

    @Test
    fun `deve fazer parse de letras LRC sincronizadas e buscar linha ativa em O(log N)`() {
        val rawLrc = """
            [00:05.20] Primeira linha da musica
            [00:12.500] Segunda linha sincronizada
            [01:02.05] Terceira linha no minuto um
        """.trimIndent()

        val lines = LyricsParser.parseLrc(rawLrc)
        assertEquals(3, lines.size)
        assertEquals(5_200L, lines[0].timeMs)
        assertEquals("Primeira linha da musica", lines[0].text)
        assertEquals(12_500L, lines[1].timeMs)
        assertEquals(62_050L, lines[2].timeMs)

        assertEquals(-1, LyricsParser.findActiveLineIndex(lines, 2_000L))
        assertEquals(0, LyricsParser.findActiveLineIndex(lines, 5_200L))
        assertEquals(1, LyricsParser.findActiveLineIndex(lines, 30_000L))
        assertEquals(2, LyricsParser.findActiveLineIndex(lines, 90_000L))
    }

    @Test
    fun `deve higienizar cookies Google mantendo apenas relevantes e gerar SAPISIDHASH`() {
        val raw = "DOCS_BLOAT=xyz123; SAPISID=meu_sapisid_secreto; SID=sid_val; UNUSED=999"
        val (clean, sap) = AuthCookieUtils.sanitizeCookieHeader(raw)

        assertEquals("SAPISID=meu_sapisid_secreto; SID=sid_val", clean)
        assertEquals("meu_sapisid_secreto", sap)

        val hash = AuthCookieUtils.generateSapisidHash("meu_sapisid_secreto", "https://music.youtube.com", 1700000000L)
        assertTrue(hash.matches(Regex("^SAPISIDHASH 1700000000_[0-9a-f]{40}$")))
        assertEquals(63, hash.length)
    }

    @Test
    fun `deve bloquear path traversal em VideoIdValidator`() {
        assertTrue(VideoIdValidator.isValid("dQw4w9WgXcQ"))
        assertTrue(VideoIdValidator.isValid("abc-123_XYZ"))
        assertFalse(VideoIdValidator.isValid(""))
        assertFalse(VideoIdValidator.isValid("../etc/passwd"))
        assertFalse(VideoIdValidator.isValid("a/b"))
        assertFalse(VideoIdValidator.isValid("a".repeat(65)))
    }

    @Test
    fun `deve extrair continuation token e stream preferindo itag 251 no InnerTubeClient`() {
        val contJson = Json.parseToJsonElement(
            """
            {
              "contents": {
                "musicPlaylistShelfRenderer": {
                  "continuations": [{"nextContinuationData": {"continuation": "tok_next_123"}}]
                }
              }
            }
            """.trimIndent()
        )
        assertEquals("tok_next_123", InnerTubeClient.extractContinuationToken(contJson))

        val playerJson = Json.parseToJsonElement(
            """
            {
              "playabilityStatus": {"status": "OK"},
              "videoDetails": {"title": "Song", "author": "Artist", "lengthSeconds": "200"},
              "streamingData": {
                "adaptiveFormats": [
                  {"itag": 140, "mimeType": "audio/mp4; codecs=\"mp4a.40.2\"", "bitrate": 128000, "url": "https://cdn.example/140"},
                  {"itag": 251, "mimeType": "audio/webm; codecs=\"opus\"", "bitrate": 160000, "url": "https://cdn.example/251"}
                ]
              }
            }
            """.trimIndent()
        )
        val info = InnerTubeClient.extractStreamInfoFromPlayerJson(playerJson, "vid123")
        assertNotNull(info)
        assertEquals("https://cdn.example/251", info!!.streamUrl)
        assertEquals(200L, info.durationSeconds)
    }

    @Test
    fun `deve embaralhar toda a playlist no SmartShuffle evitando artistas consecutivos e rebaixando recentes`() {
        val tracks = (1..40).map { i ->
            MobileTrack(
                id = "t$i",
                title = "Faixa $i",
                artist = "Artista ${(i % 8) + 1}",
                durationSeconds = 180L + i,
            )
        }
        val anchor = tracks.first()
        val recent = setOf("t2", "t3", "t4", "t5")

        val shuffled = SmartShuffle.shuffle(
            tracks = tracks,
            anchorTrack = anchor,
            recentlyPlayedIds = recent,
            random = Random(42),
        )

        assertEquals(tracks.size, shuffled.size)
        assertEquals(anchor.id, shuffled.first().id)
        assertEquals(tracks.map { it.id }.toSet(), shuffled.map { it.id }.toSet())

        // Não deve repetir o mesmo artista em sequência nas primeiras 25 posições (há 8 artistas distintos)
        for (i in 1 until 25) {
            assertFalse(
                "Artista repetido em sequência na posição $i: ${shuffled[i].artist}",
                shuffled[i].artist.equals(shuffled[i - 1].artist, ignoreCase = true)
            )
        }

        // Faixas tocadas recentemente devem ser empurradas para o fim da fila
        val lastTenIds = shuffled.takeLast(10).map { it.id }.toSet()
        assertTrue(recent.all { it in lastTenIds })
    }

    @Test
    fun `deve intensificar scrim adaptativo para capas brancas e preservar riqueza em capas escuras`() {
        val darkScrim = AdaptiveScrimCalculator.compute(averageLuminance = 0.08f)
        val lightScrim = AdaptiveScrimCalculator.compute(averageLuminance = 0.85f)

        assertTrue(lightScrim.topAlpha > darkScrim.topAlpha)
        assertTrue(lightScrim.midAlpha > darkScrim.midAlpha)
        assertTrue(lightScrim.bottomAlpha >= darkScrim.bottomAlpha)
        assertTrue(lightScrim.blurImageAlpha < darkScrim.blurImageAlpha)
    }

    @Test
    fun `deve filtrar e ordenar faixas instantaneamente dentro de playlists`() {
        val tracks = listOf(
            MobileTrack(id = "1", title = "Zebra", artist = "Banda B", durationSeconds = 120),
            MobileTrack(id = "2", title = "Aurora", artist = "Cantora A", durationSeconds = 310),
            MobileTrack(id = "3", title = "Meio", artist = "Artista C", durationSeconds = 200),
        )

        val byQuery = TrackFilterAndSort.apply(tracks, "cantora", TrackSortOrder.DEFAULT)
        assertEquals(listOf("2"), byQuery.map { it.id })

        val byTitle = TrackFilterAndSort.apply(tracks, "", TrackSortOrder.TITLE_AZ)
        assertEquals(listOf("2", "3", "1"), byTitle.map { it.id })

        val byDuration = TrackFilterAndSort.apply(tracks, "", TrackSortOrder.DURATION)
        assertEquals(listOf("2", "3", "1"), byDuration.map { it.id })

        val byOffline = TrackFilterAndSort.apply(tracks, "", TrackSortOrder.OFFLINE_FIRST, downloadedIds = setOf("3"))
        assertEquals("3", byOffline.first().id)

        assertEquals("A", TrackFilterAndSort.fastScrollLabel(tracks[1], TrackSortOrder.TITLE_AZ, 0))
        assertEquals(BackdropStyle.MESH_SHADER, BackdropStyle.fromWire("mesh"))
        assertEquals(ScrubberStyle.SQUIGGLY, ScrubberStyle.fromWire("squiggly"))
        assertEquals(MiniPlayerQuickAction.LIKE, MiniPlayerQuickAction.fromWire("like"))
    }
}
