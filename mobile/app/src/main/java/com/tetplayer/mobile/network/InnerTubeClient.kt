package com.tetplayer.mobile.network

import com.tetplayer.mobile.auth.AuthCookieUtils
import com.tetplayer.mobile.auth.InternalAuthSession
import com.tetplayer.mobile.data.LyricsResponseDto
import com.tetplayer.mobile.data.MobileAlbum
import com.tetplayer.mobile.data.MobileAlbumDetail
import com.tetplayer.mobile.data.MobileArtistDetail
import com.tetplayer.mobile.data.MobilePlaylist
import com.tetplayer.mobile.data.MobileStreamInfo
import com.tetplayer.mobile.data.MobileTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

object InnerTubeClient {
    private val json = Json { ignoreUnknownKeys = true }
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

    private const val WEB_REMIX_VERSION = "1.20240401.01.00"
    private const val YTM_ORIGIN = "https://music.youtube.com"
    private const val STREAM_CACHE_TTL_MS = 3L * 3600L * 1000L
    private const val VISITOR_TTL_MS = 12L * 3600L * 1000L

    val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(18, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    val downloadClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    @Volatile
    private var cachedVisitorData: Pair<String, Long>? = null
    private val streamInfoCache = ConcurrentHashMap<String, Pair<MobileStreamInfo, Long>>()

    fun invalidateStreamCache(videoId: String) {
        streamInfoCache.remove(videoId)
    }

    private fun webRemixContextObj(): JsonObject = buildJsonObject {
        put(
            "client",
            buildJsonObject {
                put("clientName", "WEB_REMIX")
                put("clientVersion", WEB_REMIX_VERSION)
                put("hl", "pt")
                put("gl", "BR")
            }
        )
    }

    private fun buildWebRemixRequest(
        url: String,
        bodyObj: JsonObject,
        session: InternalAuthSession,
    ): Request {
        val bodyStr = json.encodeToString(bodyObj)
        val builder = Request.Builder()
            .url(url)
            .post(bodyStr.toRequestBody(JSON_MEDIA_TYPE))
            .header("Content-Type", "application/json")
            .header("Origin", YTM_ORIGIN)
            .header("X-Origin", YTM_ORIGIN)
            .header("Referer", "$YTM_ORIGIN/")
            .header(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"
            )

        if (session.isAuthenticated && session.cookieHeader.isNotBlank()) {
            builder.header("X-Goog-AuthUser", session.authUser)
            builder.header("Cookie", session.cookieHeader)
            session.sapisid?.takeIf { it.isNotBlank() }?.let { sap ->
                builder.header("Authorization", AuthCookieUtils.generateSapisidHash(sap, YTM_ORIGIN))
            }
        }
        return builder.build()
    }

    private fun postJson(request: Request): JsonElement? {
        return try {
            httpClient.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val text = resp.body?.string() ?: return null
                json.parseToJsonElement(text)
            }
        } catch (_: Exception) {
            null
        }
    }

    fun upgradeArtworkUrl(rawUrl: String): String {
        val clean = when {
            rawUrl.startsWith("//") -> "https:$rawUrl"
            rawUrl.startsWith("http://") -> rawUrl.replaceFirst("http://", "https://")
            else -> rawUrl
        }
        if (clean.contains("googleusercontent.com") || clean.contains("ggpht.com")) {
            val eqPos = clean.lastIndexOf('=')
            if (eqPos > 0) {
                val suffix = clean.substring(eqPos)
                if (suffix.startsWith("=w") || suffix.startsWith("=s")) {
                    return "${clean.substring(0, eqPos)}=w544-h544-l90-rj"
                }
            }
        }
        if (clean.contains("i.ytimg.com/vi/") || clean.contains("img.youtube.com/vi/")) {
            return clean
                .replace("/default.jpg", "/hqdefault.jpg")
                .replace("/mqdefault.jpg", "/hqdefault.jpg")
        }
        return clean
    }

    fun parseDurationToSeconds(durationText: String?): Long? {
        if (durationText.isNullOrBlank()) return null
        val parts = durationText.trim().split(':').map { it.toLongOrNull() ?: return null }
        return when (parts.size) {
            2 -> parts[0] * 60L + parts[1]
            3 -> parts[0] * 3600L + parts[1] * 60L + parts[2]
            else -> null
        }
    }

    // ========================================================================
    // 1. Perfil Google Autenticado
    // ========================================================================

    suspend fun fetchAccountInfo(session: InternalAuthSession): Triple<String?, String?, String?> =
        withContext(Dispatchers.IO) {
            if (!session.isAuthenticated || session.cookieHeader.isBlank()) {
                return@withContext Triple(null, null, null)
            }
            val payload = buildJsonObject { put("context", webRemixContextObj()) }
            val req = buildWebRemixRequest(
                "$YTM_ORIGIN/youtubei/v1/account/account_menu?prettyPrint=false",
                payload,
                session,
            )
            val root = postJson(req)?.objOrNull() ?: return@withContext Triple(null, null, null)
            val header = root["actions"]?.arrOrNull()?.firstOrNull()?.objOrNull()
                ?.get("openPopupAction")?.objOrNull()
                ?.get("popup")?.objOrNull()
                ?.get("multiPageMenuRenderer")?.objOrNull()
                ?.get("header")?.objOrNull()
                ?.get("activeAccountHeaderRenderer")?.objOrNull()
                ?: return@withContext Triple(null, null, null)

            val name = header["accountName"]?.firstRunText()
            val email = header["email"]?.firstRunText()
            val avatar = header["avatar"]?.objOrNull()
                ?.get("thumbnails")?.arrOrNull()?.lastOrNull()?.objOrNull()
                ?.get("url")?.strOrNull()
                ?.let(::upgradeArtworkUrl)
            Triple(name, email, avatar)
        }

    // ========================================================================
    // 2. Home / Busca / Rádio Contínua
    // ========================================================================

    suspend fun getHomeRecommendations(session: InternalAuthSession): Result<List<MobileTrack>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("browseId", "FEmusic_home")
                }
                val req = buildWebRemixRequest(
                    "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false",
                    payload,
                    session,
                )
                val root = postJson(req)
                    ?: throw IllegalStateException("Não foi possível carregar recomendações do YouTube Music.")

                val tracks = ArrayList<MobileTrack>()
                extractTracksFromElement(root, tracks, skipCarousels = false)
                val deduped = tracks.distinctBy { it.id }
                if (deduped.isNotEmpty()) {
                    deduped
                } else {
                    searchMusic(session, "top hits").getOrElse { emptyList() }
                }
            }
        }

    suspend fun searchMusic(session: InternalAuthSession, query: String): Result<List<MobileTrack>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("query", query.trim())
                }
                val req = buildWebRemixRequest(
                    "$YTM_ORIGIN/youtubei/v1/search?prettyPrint=false",
                    payload,
                    session,
                )
                val root = postJson(req)
                    ?: throw IllegalStateException("Falha ao consultar busca de músicas.")
                val tracks = ArrayList<MobileTrack>()
                extractTracksFromElement(root, tracks, skipCarousels = true)
                tracks.distinctBy { it.setVideoId ?: it.id }
            }
        }

    suspend fun searchAlbums(session: InternalAuthSession, query: String): Result<List<MobileAlbum>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("query", query.trim())
                    put("params", "EgWKAQIYAWoKEAMQBBAJEAoQBQ%3D%3D")
                }
                val req = buildWebRemixRequest(
                    "$YTM_ORIGIN/youtubei/v1/search?prettyPrint=false",
                    payload,
                    session,
                )
                val root = postJson(req)
                    ?: throw IllegalStateException("Falha ao buscar álbuns.")
                val albums = ArrayList<MobileAlbum>()
                extractAlbumsFromElement(root, albums)
                albums.distinctBy { it.id }
            }
        }

    suspend fun getRadioTracks(session: InternalAuthSession, videoId: String): Result<List<MobileTrack>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("videoId", videoId)
                }
                val req = buildWebRemixRequest(
                    "$YTM_ORIGIN/youtubei/v1/next?prettyPrint=false",
                    payload,
                    session,
                )
                val tracks = ArrayList<MobileTrack>()
                postJson(req)?.let { extractTracksFromElement(it, tracks, skipCarousels = true) }
                val filtered = tracks.filter { it.id != videoId }.distinctBy { it.id }
                if (filtered.isNotEmpty()) {
                    filtered
                } else {
                    getHomeRecommendations(session).getOrElse { emptyList() }.filter { it.id != videoId }
                }
            }
        }

    // ========================================================================
    // 3. Biblioteca: Playlists, Álbuns e Artistas
    // ========================================================================

    suspend fun getUserPlaylists(session: InternalAuthSession): Result<List<MobilePlaylist>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val playlists = ArrayList<MobilePlaylist>()
                playlists.add(
                    MobilePlaylist(
                        id = "VLLM",
                        title = "Músicas Curtidas",
                        subtitle = "Sua coleção automática do YouTube Music",
                        artworkUrl = "https://www.gstatic.com/youtube/media/ytm/images/pbg/liked-songs-600.png",
                    )
                )

                val browseUrl = "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false"
                val likedPayload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("browseId", "FEmusic_liked_playlists")
                }
                postJson(buildWebRemixRequest(browseUrl, likedPayload, session))?.let {
                    extractPlaylistsFromElement(it, playlists)
                }

                if (playlists.size <= 1 && session.isAuthenticated) {
                    val landingPayload = buildJsonObject {
                        put("context", webRemixContextObj())
                        put("browseId", "FEmusic_library_landing")
                    }
                    postJson(buildWebRemixRequest(browseUrl, landingPayload, session))?.let {
                        extractPlaylistsFromElement(it, playlists)
                    }
                }
                playlists.distinctBy { it.id }
            }
        }

    suspend fun getPlaylistTracks(
        session: InternalAuthSession,
        playlistId: String,
        maxPages: Int = 15,
    ): Result<List<MobileTrack>> = withContext(Dispatchers.IO) {
        runCatching {
            val browseUrl = "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false"
            val browseId = if (playlistId.startsWith("VL") || playlistId.startsWith("FE")) {
                playlistId
            } else {
                "VL$playlistId"
            }

            val initialPayload = buildJsonObject {
                put("context", webRemixContextObj())
                put("browseId", browseId)
            }
            val firstRoot = postJson(buildWebRemixRequest(browseUrl, initialPayload, session))
                ?: throw IllegalStateException("Não foi possível carregar faixas da playlist.")

            val tracks = ArrayList<MobileTrack>()
            extractTracksFromElement(firstRoot, tracks, skipCarousels = true)

            var continuation = extractContinuationToken(firstRoot)
            val visited = HashSet<String>()
            var pageCount = 1

            while (continuation != null && pageCount < maxPages && visited.add(continuation)) {
                val contPayload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("continuation", continuation)
                }
                val contRoot = postJson(buildWebRemixRequest(browseUrl, contPayload, session)) ?: break
                val before = tracks.size
                extractTracksFromElement(contRoot, tracks, skipCarousels = true)
                if (tracks.size == before) break
                continuation = extractContinuationToken(contRoot)
                pageCount += 1
            }

            tracks.distinctBy { it.setVideoId ?: it.id }
        }
    }

    suspend fun getUserAlbums(session: InternalAuthSession): Result<List<MobileAlbum>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val browseUrl = "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false"
                val albums = ArrayList<MobileAlbum>()

                if (session.isAuthenticated) {
                    val payload = buildJsonObject {
                        put("context", webRemixContextObj())
                        put("browseId", "FEmusic_liked_albums")
                    }
                    postJson(buildWebRemixRequest(browseUrl, payload, session))?.let {
                        extractAlbumsFromElement(it, albums)
                    }
                }

                if (albums.isEmpty()) {
                    val payload = buildJsonObject {
                        put("context", webRemixContextObj())
                        put("browseId", "FEmusic_new_releases")
                    }
                    postJson(buildWebRemixRequest(browseUrl, payload, session))?.let {
                        extractAlbumsFromElement(it, albums)
                    }
                }

                if (albums.isEmpty()) {
                    return@runCatching searchAlbums(session, "top albums").getOrElse { emptyList() }
                }

                albums.distinctBy { it.id }
            }
        }

    suspend fun getAlbumDetails(
        session: InternalAuthSession,
        browseId: String,
    ): Result<MobileAlbumDetail> = withContext(Dispatchers.IO) {
        runCatching {
            val browseUrl = "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false"
            val cleanId = when {
                browseId.startsWith("VL") -> browseId
                browseId.startsWith("OLAK5uy_") -> "VL$browseId"
                else -> browseId
            }

            val payload = buildJsonObject {
                put("context", webRemixContextObj())
                put("browseId", cleanId)
            }
            var root = postJson(buildWebRemixRequest(browseUrl, payload, session))
                ?: throw IllegalStateException("Não foi possível carregar detalhes do álbum.")

            if (findHeaderRenderer(root) == null && cleanId.startsWith("VL")) {
                findMprebId(root)?.let { mpreb ->
                    val canonPayload = buildJsonObject {
                        put("context", webRemixContextObj())
                        put("browseId", mpreb)
                    }
                    postJson(buildWebRemixRequest(browseUrl, canonPayload, session))?.let { root = it }
                }
            }

            val header = findHeaderRenderer(root)
            var title = header?.get("title")?.joinedRunsText()?.takeIf { it.isNotBlank() } ?: "Álbum"
            var artist = "Artista"
            var artistId: String? = null
            var year: String? = null
            var albumType: String? = null

            val strapRuns = header?.get("straplineTextOne")?.runsOrNull()
            if (strapRuns != null) {
                for (r in strapRuns) {
                    val txt = r.objOrNull()?.get("text")?.strOrNull()?.trim().orEmpty()
                    val bid = r.objOrNull()?.browseIdOrNull()
                    if (bid != null && bid.startsWith("UC")) {
                        artist = txt
                        artistId = bid
                        break
                    } else if (artist == "Artista" && txt.isNotEmpty() && txt != "•") {
                        artist = txt
                    }
                }
            }

            header?.get("subtitle")?.runsOrNull()?.forEach { r ->
                val txt = r.objOrNull()?.get("text")?.strOrNull()?.trim().orEmpty()
                val lower = txt.lowercase()
                if (lower == "álbum" || lower == "album" || lower == "ep" || lower == "single") {
                    albumType = txt
                } else if (txt.length == 4 && txt.all { it.isDigit() }) {
                    year = txt
                } else if (artist == "Artista") {
                    val bid = r.objOrNull()?.browseIdOrNull()
                    if (bid != null && bid.startsWith("UC")) {
                        artist = txt
                        artistId = bid
                    }
                }
            }

            var artwork = header?.let {
                extractThumbnailUrl(it["thumbnail"]) ?: extractThumbnailUrl(it["foregroundThumbnail"])
            }
            val description = header?.get("description")?.joinedRunsText()?.takeIf { it.isNotBlank() }

            val rawTracks = ArrayList<MobileTrack>()
            extractTracksFromElement(root, rawTracks, skipCarousels = true)

            if (artwork == null) {
                artwork = rawTracks.firstNotNullOfOrNull { it.artworkUrl }
            }
            if (artist == "Artista" && rawTracks.isNotEmpty()) {
                artist = rawTracks.first().artist
            }
            if (title == "Álbum" && rawTracks.isNotEmpty()) {
                rawTracks.firstNotNullOfOrNull { it.album }?.let { title = it }
            }

            val normalizedTracks = rawTracks.distinctBy { it.id }.map { t ->
                t.copy(
                    artist = if (t.artist == "Artista" || t.artist.isBlank()) artist else t.artist,
                    artistId = t.artistId ?: artistId,
                    album = t.album ?: title,
                    albumId = t.albumId ?: browseId,
                    artworkUrl = artwork ?: t.artworkUrl,
                )
            }

            MobileAlbumDetail(
                id = browseId,
                title = title,
                artist = artist,
                artistId = artistId,
                year = year,
                artworkUrl = artwork,
                albumType = albumType,
                description = description,
                tracks = normalizedTracks,
            )
        }
    }

    suspend fun getArtistDetails(
        session: InternalAuthSession,
        artistId: String?,
        artistName: String?,
    ): Result<MobileArtistDetail> = withContext(Dispatchers.IO) {
        runCatching {
            val fallbackName = artistName?.trim()?.takeIf { it.isNotEmpty() } ?: "Artista"
            var ucId = artistId?.trim()?.takeIf { it.startsWith("UC") }

            if (ucId == null && fallbackName != "Artista") {
                val searchPayload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("query", fallbackName)
                }
                postJson(
                    buildWebRemixRequest(
                        "$YTM_ORIGIN/youtubei/v1/search?prettyPrint=false",
                        searchPayload,
                        session
                    )
                )?.let { ucId = findFirstArtistUcId(it) }
            }

            if (ucId != null) {
                val browsePayload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("browseId", ucId)
                }
                val root = postJson(
                    buildWebRemixRequest(
                        "$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false",
                        browsePayload,
                        session
                    )
                )
                if (root != null) {
                    val hdrObj = root.objOrNull()?.get("header")?.objOrNull()
                    val hdr = hdrObj?.get("musicImmersiveHeaderRenderer")?.objOrNull()
                        ?: hdrObj?.get("musicVisualHeaderRenderer")?.objOrNull()
                        ?: hdrObj?.get("musicResponsiveHeaderRenderer")?.objOrNull()

                    val name = hdr?.get("title")?.joinedRunsText()?.takeIf { it.isNotBlank() } ?: fallbackName
                    val subscribers = hdr?.get("subscriptionButton")?.objOrNull()
                        ?.get("subscribeButtonRenderer")?.objOrNull()
                        ?.get("subscriberCountText")?.joinedRunsText()
                    val listeners = hdr?.get("monthlyListenerCount")?.joinedRunsText()
                    val description = hdr?.get("description")?.joinedRunsText()
                    var artwork = hdr?.let {
                        extractThumbnailUrl(it["thumbnail"]) ?: extractThumbnailUrl(it["foregroundThumbnail"])
                    }

                    val tracks = ArrayList<MobileTrack>()
                    val albums = ArrayList<MobileAlbum>()
                    extractTracksFromElement(root, tracks, skipCarousels = true)
                    extractAlbumsFromElement(root, albums)

                    val finalTracks = (if (tracks.isEmpty()) {
                        searchMusic(session, name).getOrElse { emptyList() }
                    } else tracks).distinctBy { it.id }.map { t ->
                        t.copy(
                            artist = if (t.artist == "Artista" || t.artist.isBlank()) name else t.artist,
                            artistId = t.artistId ?: ucId,
                        )
                    }

                    if (artwork == null) {
                        artwork = finalTracks.firstNotNullOfOrNull { it.artworkUrl }
                            ?: albums.firstNotNullOfOrNull { it.artworkUrl }
                    }

                    return@runCatching MobileArtistDetail(
                        id = ucId!!,
                        name = name,
                        description = description,
                        subscribers = subscribers,
                        monthlyListeners = listeners,
                        artworkUrl = artwork,
                        tracks = finalTracks,
                        albums = albums.distinctBy { it.id },
                    )
                }
            }

            val fallbackTracks = searchMusic(session, fallbackName).getOrElse { emptyList() }
            MobileArtistDetail(
                id = "artist_$fallbackName",
                name = fallbackName,
                artworkUrl = fallbackTracks.firstNotNullOfOrNull { it.artworkUrl },
                tracks = fallbackTracks,
                albums = emptyList(),
            )
        }
    }

    // ========================================================================
    // 4. Curtidas & Operações de Playlist
    // ========================================================================

    suspend fun setTrackLiked(
        session: InternalAuthSession,
        videoId: String,
        liked: Boolean,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            if (!session.isAuthenticated || session.cookieHeader.isBlank()) {
                throw IllegalStateException("Faça login com sua conta Google para curtir músicas.")
            }
            val endpoint = if (liked) "like/like" else "like/removelike"
            val payload = buildJsonObject {
                put("context", webRemixContextObj())
                put("target", buildJsonObject { put("videoId", videoId) })
            }
            val req = buildWebRemixRequest("$YTM_ORIGIN/youtubei/v1/$endpoint?prettyPrint=false", payload, session)
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    throw IllegalStateException("YouTube Music retornou HTTP ${resp.code}")
                }
            }
        }
    }

    suspend fun createPlaylist(
        session: InternalAuthSession,
        title: String,
        description: String? = null,
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            if (!session.isAuthenticated) {
                throw IllegalStateException("Faça login com sua conta Google para criar playlists.")
            }
            val payload = buildJsonObject {
                put("context", webRemixContextObj())
                put("title", title.trim())
                put("privacyStatus", "PRIVATE")
                if (!description.isNullOrBlank()) {
                    put("description", description.trim())
                }
            }
            val req = buildWebRemixRequest(
                "$YTM_ORIGIN/youtubei/v1/playlist/create?prettyPrint=false",
                payload,
                session,
            )
            val root = postJson(req)?.objOrNull()
                ?: throw IllegalStateException("Não foi possível criar a playlist.")
            root["playlistId"]?.strOrNull() ?: ""
        }
    }

    suspend fun addTrackToPlaylist(
        session: InternalAuthSession,
        playlistId: String,
        videoId: String,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            if (!session.isAuthenticated) {
                throw IllegalStateException("Faça login com sua conta Google para editar playlists.")
            }
            val cleanId = playlistId.removePrefix("VL")
            val payload = buildJsonObject {
                put("context", webRemixContextObj())
                put("playlistId", cleanId)
                put(
                    "actions",
                    buildJsonArray {
                        add(
                            buildJsonObject {
                                put("action", "ACTION_ADD_VIDEO")
                                put("addedVideoId", videoId)
                                put("dedupeOption", "DEDUPE_OPTION_SKIP")
                            }
                        )
                    }
                )
            }
            val req = buildWebRemixRequest(
                "$YTM_ORIGIN/youtubei/v1/browse/edit_playlist?prettyPrint=false",
                payload,
                session,
            )
            val root = postJson(req)?.objOrNull()
                ?: throw IllegalStateException("Falha ao adicionar faixa na playlist.")
            val status = root["status"]?.strOrNull().orEmpty()
            if (status.isNotEmpty() && status != "STATUS_SUCCEEDED" && status != "STATUS_SUCCESS") {
                throw IllegalStateException("Operação recusada ($status)")
            }
        }
    }

    // ========================================================================
    // 5. Resolução Direta de Stream de Áudio (VISIONOS -> WEB_REMIX -> IOS -> ANDROID_VR)
    // ========================================================================

    private fun getOrFetchVisitorData(videoId: String): String? {
        cachedVisitorData?.let { (vData, ts) ->
            if (System.currentTimeMillis() - ts < VISITOR_TTL_MS) return vData
        }
        val target = videoId.ifBlank { "9bZkp7q19f0" }
        val req = Request.Builder()
            .url("https://www.youtube.com/watch?v=$target")
            .header(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"
            )
            .build()
        return try {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val html = resp.body?.string() ?: return null
                val marker = "\"VISITOR_DATA\":\""
                val idx = html.indexOf(marker).takeIf { it >= 0 }?.plus(marker.length)
                    ?: html.indexOf("\"visitorData\":\"").takeIf { it >= 0 }?.plus(15)
                    ?: return null
                val end = html.indexOf('"', idx)
                if (end <= idx) return null
                val extracted = html.substring(idx, end)
                if (extracted.isNotEmpty()) {
                    cachedVisitorData = extracted to System.currentTimeMillis()
                    extracted
                } else null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun extractStreamInfoFromPlayerJson(root: JsonElement, videoId: String): MobileStreamInfo? {
        val obj = root.objOrNull() ?: return null
        val status = obj["playabilityStatus"]?.objOrNull()?.get("status")?.strOrNull()
        if (status != "OK") return null

        val details = obj["videoDetails"]?.objOrNull()
        val title = details?.get("title")?.strOrNull() ?: "Música"
        val artist = details?.get("author")?.strOrNull() ?: "Artista"
        val durationSec = details?.get("lengthSeconds")?.strOrNull()?.toLongOrNull()
        val artwork = details?.get("thumbnail")?.objOrNull()
            ?.get("thumbnails")?.arrOrNull()?.lastOrNull()?.objOrNull()
            ?.get("url")?.strOrNull()
            ?.let(::upgradeArtworkUrl)

        val formats = obj["streamingData"]?.objOrNull()?.get("adaptiveFormats")?.arrOrNull() ?: return null
        val audioFormats = formats.mapNotNull { it.objOrNull() }.filter { f ->
            val mime = f["mimeType"]?.strOrNull().orEmpty()
            mime.startsWith("audio/") && !f["url"]?.strOrNull().isNullOrBlank()
        }
        if (audioFormats.isEmpty()) return null

        val best = audioFormats.maxWithOrNull(
            compareBy<JsonObject> { f ->
                when (f["itag"]?.intOrNull()) {
                    251 -> 2
                    140 -> 1
                    else -> 0
                }
            }.thenBy { f -> f["bitrate"]?.longOrNull() ?: 0L }
        ) ?: return null

        val streamUrl = best["url"]?.strOrNull() ?: return null
        val mimeType = best["mimeType"]?.strOrNull()
        val bitrate = best["bitrate"]?.longOrNull()
        val loudness = obj["playerConfig"]?.objOrNull()
            ?.get("audioConfig")?.objOrNull()
            ?.get("loudnessDb")?.let { it.jsonPrimitive.doubleOrNull ?: it.strOrNull()?.toDoubleOrNull() }

        return MobileStreamInfo(
            videoId = videoId,
            title = title,
            artist = artist,
            artworkUrl = artwork,
            streamUrl = streamUrl,
            durationSeconds = durationSec,
            bitrate = bitrate,
            mimeType = mimeType,
            loudnessDb = loudness,
        )
    }

    suspend fun getStreamInfo(
        session: InternalAuthSession,
        videoId: String,
        forceRefresh: Boolean = false,
    ): MobileStreamInfo? = withContext(Dispatchers.IO) {
        if (!forceRefresh) {
            streamInfoCache[videoId]?.let { (cached, ts) ->
                if (System.currentTimeMillis() - ts < STREAM_CACHE_TTL_MS) return@withContext cached
            }
        } else {
            streamInfoCache.remove(videoId)
        }

        val playerYtUrl = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"

        // 1. VISIONOS com VISITOR_DATA (itag 251/140 direto sem cipher e sem throttling)
        getOrFetchVisitorData(videoId)?.let { visitorData ->
            val visionPayload = buildJsonObject {
                put(
                    "context",
                    buildJsonObject {
                        put(
                            "client",
                            buildJsonObject {
                                put("clientName", "VISIONOS")
                                put("clientVersion", "1.02")
                                put("deviceMake", "Apple")
                                put("deviceModel", "RealityDevice17,1")
                                put(
                                    "userAgent",
                                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
                                )
                                put("osName", "visionOS")
                                put("osVersion", "26.5.23O471")
                                put("hl", "pt")
                                put("gl", "BR")
                            }
                        )
                    }
                )
                put("videoId", videoId)
                put(
                    "playbackContext",
                    buildJsonObject {
                        put(
                            "contentPlaybackContext",
                            buildJsonObject {
                                put("html5Preference", "HTML5_PREF_WANTS")
                                put("signatureTimestamp", 20760)
                            }
                        )
                    }
                )
                put("contentCheckOk", true)
                put("racyCheckOk", true)
            }
            val visionReq = Request.Builder()
                .url(playerYtUrl)
                .post(json.encodeToString(visionPayload).toRequestBody(JSON_MEDIA_TYPE))
                .header("Content-Type", "application/json")
                .header(
                    "User-Agent",
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
                )
                .header("X-YouTube-Client-Name", "101")
                .header("X-YouTube-Client-Version", "1.02")
                .header("Origin", "https://www.youtube.com")
                .header("X-Goog-Visitor-Id", visitorData)
                .build()

            postJson(visionReq)?.let { extractStreamInfoFromPlayerJson(it, videoId) }?.let { info ->
                cacheStreamInfo(videoId, info)
                return@withContext info
            }
            cachedVisitorData = null
        }

        // 2. WEB_REMIX autenticado
        val ytmPayload = buildJsonObject {
            put("context", webRemixContextObj())
            put("videoId", videoId)
        }
        postJson(
            buildWebRemixRequest("$YTM_ORIGIN/youtubei/v1/player?prettyPrint=false", ytmPayload, session)
        )?.let { extractStreamInfoFromPlayerJson(it, videoId) }?.let { info ->
            cacheStreamInfo(videoId, info)
            return@withContext info
        }

        // 3. IOS fallback
        val iosPayload = buildJsonObject {
            put(
                "context",
                buildJsonObject {
                    put(
                        "client",
                        buildJsonObject {
                            put("clientName", "IOS")
                            put("clientVersion", "20.03.2")
                            put("deviceMake", "Apple")
                            put("deviceModel", "iPhone16,2")
                            put("osName", "iOS")
                            put("osVersion", "18.3.0.22D63")
                            put("hl", "pt")
                            put("gl", "BR")
                        }
                    )
                }
            )
            put("videoId", videoId)
        }
        val iosReq = Request.Builder()
            .url(playerYtUrl)
            .post(json.encodeToString(iosPayload).toRequestBody(JSON_MEDIA_TYPE))
            .header("Content-Type", "application/json")
            .header("User-Agent", "com.google.ios.youtube/20.03.2 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X;)")
            .header("X-YouTube-Client-Name", "5")
            .header("X-YouTube-Client-Version", "20.03.2")
            .header("Origin", "https://www.youtube.com")
            .build()
        postJson(iosReq)?.let { extractStreamInfoFromPlayerJson(it, videoId) }?.let { info ->
            cacheStreamInfo(videoId, info)
            return@withContext info
        }

        // 4. ANDROID_VR fallback
        val vrPayload = buildJsonObject {
            put(
                "context",
                buildJsonObject {
                    put(
                        "client",
                        buildJsonObject {
                            put("clientName", "ANDROID_VR")
                            put("clientVersion", "1.56.21")
                            put("deviceMake", "Oculus")
                            put("deviceModel", "Quest 3")
                            put("osName", "Android")
                            put("osVersion", "12")
                            put("hl", "pt")
                            put("gl", "BR")
                        }
                    )
                }
            )
            put("videoId", videoId)
        }
        val vrReq = Request.Builder()
            .url(playerYtUrl)
            .post(json.encodeToString(vrPayload).toRequestBody(JSON_MEDIA_TYPE))
            .header("Content-Type", "application/json")
            .header("User-Agent", "Dalvik/2.1.0 (Linux; U; Android 12; Quest 3 Build/SQ3A.220605.009.A1)")
            .header("X-YouTube-Client-Name", "28")
            .header("X-YouTube-Client-Version", "1.56.21")
            .header("Origin", "https://www.youtube.com")
            .build()
        postJson(vrReq)?.let { extractStreamInfoFromPlayerJson(it, videoId) }?.let { info ->
            cacheStreamInfo(videoId, info)
            return@withContext info
        }

        null
    }

    private fun cacheStreamInfo(videoId: String, info: MobileStreamInfo) {
        if (streamInfoCache.size >= 64) {
            val now = System.currentTimeMillis()
            streamInfoCache.entries.removeIf { now - it.value.second >= STREAM_CACHE_TTL_MS }
        }
        streamInfoCache[videoId] = info to System.currentTimeMillis()
    }

    // ========================================================================
    // 6. Letras Sincronizadas (LRCLIB -> YouTube Music Fallback)
    // ========================================================================

    suspend fun fetchLyrics(
        session: InternalAuthSession,
        title: String,
        artist: String,
        videoId: String,
    ): LyricsResponseDto = withContext(Dispatchers.IO) {
        val cleanTitle = title.replace(Regex("""\s*\((?:Official|Video|Audio|Lyric|MV).*?\)""", RegexOption.IGNORE_CASE), "").trim()
        val cleanArtist = artist.split(',', '&', '(').firstOrNull()?.trim().orEmpty()

        // 1. LRCLIB busca exata e por q=
        if (cleanTitle.isNotEmpty()) {
            val encTrack = URLEncoder.encode(cleanTitle, "UTF-8")
            val encArtist = URLEncoder.encode(cleanArtist, "UTF-8")
            val getReq = Request.Builder()
                .url("https://lrclib.net/api/get?track_name=$encTrack&artist_name=$encArtist")
                .header("User-Agent", "TetPlayerMobile/0.3.0")
                .build()
            postOrGetJson(getReq)?.objOrNull()?.let { obj ->
                val synced = obj["syncedLyrics"]?.strOrNull()?.takeIf { it.isNotBlank() }
                val plain = obj["plainLyrics"]?.strOrNull()?.takeIf { it.isNotBlank() }
                if (synced != null || plain != null) {
                    return@withContext LyricsResponseDto(synced = synced, plain = plain, source = "LRCLIB")
                }
            }

            val q = URLEncoder.encode("$cleanTitle $cleanArtist".trim(), "UTF-8")
            val searchReq = Request.Builder()
                .url("https://lrclib.net/api/search?q=$q")
                .header("User-Agent", "TetPlayerMobile/0.3.0")
                .build()
            postOrGetJson(searchReq)?.arrOrNull()?.firstNotNullOfOrNull { item ->
                val obj = item.objOrNull() ?: return@firstNotNullOfOrNull null
                val synced = obj["syncedLyrics"]?.strOrNull()?.takeIf { it.isNotBlank() }
                val plain = obj["plainLyrics"]?.strOrNull()?.takeIf { it.isNotBlank() }
                if (synced != null || plain != null) {
                    LyricsResponseDto(synced = synced, plain = plain, source = "LRCLIB")
                } else null
            }?.let { return@withContext it }
        }

        // 2. Fallback para letra em texto do YouTube Music
        if (videoId.isNotBlank()) {
            val nextPayload = buildJsonObject {
                put("context", webRemixContextObj())
                put("videoId", videoId)
            }
            val nextRoot = postJson(
                buildWebRemixRequest("$YTM_ORIGIN/youtubei/v1/next?prettyPrint=false", nextPayload, session)
            )
            val lyricsBrowseId = nextRoot?.let(::findLyricsBrowseId)
            if (!lyricsBrowseId.isNullOrBlank()) {
                val brPayload = buildJsonObject {
                    put("context", webRemixContextObj())
                    put("browseId", lyricsBrowseId)
                }
                val brRoot = postJson(
                    buildWebRemixRequest("$YTM_ORIGIN/youtubei/v1/browse?prettyPrint=false", brPayload, session)
                )
                val plainText = brRoot?.let(::extractShelfLyrics)
                if (!plainText.isNullOrBlank()) {
                    return@withContext LyricsResponseDto(
                        synced = null,
                        plain = plainText,
                        source = "YouTube Music",
                    )
                }
            }
        }

        LyricsResponseDto(synced = null, plain = null, source = "Nenhuma")
    }

    private fun postOrGetJson(request: Request): JsonElement? = postJson(request)

    // ========================================================================
    // Extratores Recursivos de Renderers InnerTube
    // ========================================================================

    fun extractContinuationToken(el: JsonElement): String? {
        when (el) {
            is JsonObject -> {
                el["continuationItemRenderer"]?.objOrNull()
                    ?.get("continuationEndpoint")?.objOrNull()
                    ?.get("continuationCommand")?.objOrNull()
                    ?.get("token")?.strOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }

                el["continuationCommand"]?.objOrNull()
                    ?.get("token")?.strOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }

                el["nextContinuationData"]?.objOrNull()
                    ?.get("continuation")?.strOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }

                for (shelfKey in listOf(
                    "musicPlaylistShelfRenderer",
                    "musicShelfRenderer",
                    "musicPlaylistShelfContinuation",
                )) {
                    el[shelfKey]?.objOrNull()?.let { shelf ->
                        shelf["contents"]?.arrOrNull()?.lastOrNull()?.let { last ->
                            extractContinuationToken(last)?.let { return it }
                        }
                        shelf["continuations"]?.arrOrNull()?.forEach { c ->
                            extractContinuationToken(c)?.let { return it }
                        }
                    }
                }

                el["appendContinuationItemsAction"]?.objOrNull()
                    ?.get("continuationItems")?.arrOrNull()?.lastOrNull()?.let { last ->
                        extractContinuationToken(last)?.let { return it }
                    }

                el["sectionListRenderer"]?.objOrNull()?.get("contents")?.let { sec ->
                    extractContinuationToken(sec)?.let { return it }
                }

                el["continuations"]?.arrOrNull()?.forEach { c ->
                    extractContinuationToken(c)?.let { return it }
                }

                for ((k, v) in el) {
                    if (k in setOf(
                            "sectionListRenderer",
                            "musicResponsiveListItemRenderer",
                            "playlistPanelVideoRenderer",
                            "musicTwoRowItemRenderer",
                            "musicCarouselShelfRenderer",
                        )
                    ) continue
                    extractContinuationToken(v)?.let { return it }
                }
            }
            is JsonArray -> {
                for (i in el.indices.reversed()) {
                    extractContinuationToken(el[i])?.let { return it }
                }
            }
            else -> {}
        }
        return null
    }

    fun extractTracksFromElement(
        el: JsonElement,
        out: MutableList<MobileTrack>,
        skipCarousels: Boolean,
    ) {
        when (el) {
            is JsonObject -> {
                el["musicResponsiveListItemRenderer"]?.objOrNull()?.let { item ->
                    parseResponsiveTrack(item)?.let(out::add)
                    return
                }
                el["musicTwoRowItemRenderer"]?.objOrNull()?.let { item ->
                    parseTwoRowTrack(item)?.let(out::add)
                    return
                }
                el["playlistPanelVideoRenderer"]?.objOrNull()?.let { item ->
                    parsePanelTrack(item)?.let(out::add)
                    return
                }
                for ((k, v) in el) {
                    if (skipCarousels && k == "musicCarouselShelfRenderer") continue
                    extractTracksFromElement(v, out, skipCarousels)
                }
            }
            is JsonArray -> el.forEach { extractTracksFromElement(it, out, skipCarousels) }
            else -> {}
        }
    }

    private fun parseResponsiveTrack(item: JsonObject): MobileTrack? {
        val videoId = item["playlistItemData"]?.objOrNull()?.get("videoId")?.strOrNull()
            ?: item["overlay"]?.objOrNull()
                ?.get("musicItemThumbnailOverlayRenderer")?.objOrNull()
                ?.get("content")?.objOrNull()
                ?.get("musicPlayButtonRenderer")?.objOrNull()
                ?.get("playNavigationEndpoint")?.objOrNull()
                ?.get("watchEndpoint")?.objOrNull()
                ?.get("videoId")?.strOrNull()
            ?: return null

        val flexCols = item["flexColumns"]?.arrOrNull() ?: return null
        if (flexCols.isEmpty()) return null

        val title = flexCols.getOrNull(0)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.firstRunText()
            ?: "Música"

        var artist = "Artista"
        var artistId: String? = null
        var album: String? = null
        var albumId: String? = null
        var duration: String? = null

        val secondRuns = flexCols.getOrNull(1)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.runsOrNull()

        if (secondRuns != null) {
            for (rEl in secondRuns) {
                val r = rEl.objOrNull() ?: continue
                val txt = r["text"]?.strOrNull()?.trim().orEmpty()
                val bid = r.browseIdOrNull()
                if (bid != null) {
                    if (bid.startsWith("UC") && artistId == null) {
                        artist = txt
                        artistId = bid
                    } else if ((bid.startsWith("MPREb_") || bid.startsWith("OLAK5uy_")) && albumId == null) {
                        album = txt
                        albumId = bid
                    }
                }
                if (duration == null && txt.contains(':') && txt.length <= 8 && !txt.contains(' ')) {
                    duration = txt
                }
            }

            if (artist == "Artista" || album == null) {
                val sections = secondRuns
                    .mapNotNull { it.objOrNull()?.get("text")?.strOrNull()?.trim() }
                    .filter { it.isNotEmpty() && it != "•" }
                    .filter { sec ->
                        val l = sec.lowercase()
                        l !in setOf("música", "musica", "song", "canção", "cancao", "vídeo", "video") &&
                            !l.contains("visualiza") && !l.contains("views") &&
                            !l.contains("reprodu") && !l.contains("plays") &&
                            !(sec.contains(':') && sec.length <= 8)
                    }
                if (artist == "Artista") {
                    sections.firstOrNull()?.let { artist = it }
                }
                if (album == null && sections.size > 1) {
                    album = sections[1]
                }
            }
        }

        if (duration == null) {
            duration = item["fixedColumns"]?.arrOrNull()?.firstOrNull()?.objOrNull()
                ?.get("musicResponsiveListItemFixedColumnRenderer")?.objOrNull()
                ?.get("text")?.firstRunText()
                ?.takeIf { it.contains(':') }
        }

        val artwork = extractThumbnailUrl(item["thumbnail"])
            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
        val setVideoId = item["playlistItemData"]?.objOrNull()
            ?.get("playlistSetVideoId")?.strOrNull()
            ?.takeIf { it.isNotBlank() && it != "to_be_updated_by_client" }

        return MobileTrack(
            id = videoId,
            title = title,
            artist = artist,
            artistId = artistId,
            album = album,
            albumId = albumId,
            duration = duration,
            durationSeconds = parseDurationToSeconds(duration),
            artworkUrl = artwork,
            setVideoId = setVideoId,
        )
    }

    private val IGNORED_ARTIST_LABELS = setOf(
        "música", "musica", "song", "canção", "cancao",
        "vídeo", "video", "single", "ep", "álbum", "album",
    )

    private fun extractArtistFromRuns(runs: JsonArray?): Pair<String, String?> {
        if (runs == null) return "Artista" to null
        // 1. Prioriza o run com link de canal/artista (UC...)
        for (el in runs) {
            val obj = el.objOrNull() ?: continue
            val bid = obj.browseIdOrNull()
            val txt = obj["text"]?.strOrNull()?.trim().orEmpty()
            if (bid != null && bid.startsWith("UC") && txt.isNotEmpty()) {
                return txt to bid
            }
        }
        // 2. Fallback: primeiro texto relevante ignorando "•", prefixos "Música"/"Vídeo" e contagens
        val fallback = runs
            .mapNotNull { it.objOrNull()?.get("text")?.strOrNull()?.trim() }
            .firstOrNull { sec ->
                val l = sec.lowercase()
                sec.isNotEmpty() && sec != "•" && sec != "·" &&
                    l !in IGNORED_ARTIST_LABELS &&
                    !l.contains("visualiza") && !l.contains("views") &&
                    !l.contains("reprodu") && !l.contains("plays") &&
                    !(sec.contains(':') && sec.length <= 8)
            }
        return (fallback ?: "Artista") to null
    }

    private fun parseTwoRowTrack(item: JsonObject): MobileTrack? {
        val videoId = item["navigationEndpoint"]?.objOrNull()
            ?.get("watchEndpoint")?.objOrNull()
            ?.get("videoId")?.strOrNull()
            ?: return null
        val title = item["title"]?.firstRunText() ?: "Música"
        val (artist, artistId) = extractArtistFromRuns(item["subtitle"]?.runsOrNull())
        val artwork = extractThumbnailUrl(item["thumbnailRenderer"])
            ?: extractThumbnailUrl(item["thumbnail"])
            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

        return MobileTrack(
            id = videoId,
            title = title,
            artist = artist,
            artistId = artistId,
            artworkUrl = artwork,
        )
    }

    private fun parsePanelTrack(item: JsonObject): MobileTrack? {
        val videoId = item["videoId"]?.strOrNull()?.takeIf { it.isNotEmpty() } ?: return null
        val title = item["title"]?.firstRunText() ?: "Música"
        val bylineRuns = item["longBylineText"]?.runsOrNull() ?: item["shortBylineText"]?.runsOrNull()
        val (artist, artistId) = extractArtistFromRuns(bylineRuns)
        val duration = item["lengthText"]?.firstRunText()
        val artwork = extractThumbnailUrl(item["thumbnail"])
            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

        return MobileTrack(
            id = videoId,
            title = title,
            artist = artist,
            artistId = artistId,
            duration = duration,
            durationSeconds = parseDurationToSeconds(duration),
            artworkUrl = artwork,
        )
    }

    private fun extractPlaylistsFromElement(el: JsonElement, out: MutableList<MobilePlaylist>) {
        when (el) {
            is JsonObject -> {
                el["musicTwoRowItemRenderer"]?.objOrNull()?.let { item ->
                    parsePlaylistTwoRow(item)?.let(out::add)
                    return
                }
                el["musicResponsiveListItemRenderer"]?.objOrNull()?.let { item ->
                    parsePlaylistResponsive(item)?.let(out::add)
                    return
                }
                el.values.forEach { extractPlaylistsFromElement(it, out) }
            }
            is JsonArray -> el.forEach { extractPlaylistsFromElement(it, out) }
            else -> {}
        }
    }

    private fun parsePlaylistTwoRow(item: JsonObject): MobilePlaylist? {
        val nav = item["navigationEndpoint"]?.objOrNull() ?: return null
        val browseId = nav["browseEndpoint"]?.objOrNull()?.get("browseId")?.strOrNull()
            ?: nav["watchEndpoint"]?.objOrNull()?.get("playlistId")?.strOrNull()
            ?: return null
        if (!isValidPlaylistBrowseId(browseId)) return null

        val title = item["title"]?.firstRunText() ?: "Playlist"
        if (title.lowercase() in setOf("nova playlist", "new playlist")) return null
        val subtitle = item["subtitle"]?.joinedRunsText(" ")
        val artwork = extractThumbnailUrl(item["thumbnailRenderer"])
            ?: extractThumbnailUrl(item["thumbnail"])
        return MobilePlaylist(id = browseId, title = title, subtitle = subtitle, artworkUrl = artwork)
    }

    private fun parsePlaylistResponsive(item: JsonObject): MobilePlaylist? {
        val nav = item["navigationEndpoint"]?.objOrNull()
        val browseId = nav?.get("browseEndpoint")?.objOrNull()?.get("browseId")?.strOrNull()
            ?: nav?.get("watchEndpoint")?.objOrNull()?.get("playlistId")?.strOrNull()
            ?: return null
        if (!isValidPlaylistBrowseId(browseId)) return null

        val flex = item["flexColumns"]?.arrOrNull()
        val title = flex?.getOrNull(0)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.firstRunText()
            ?: "Playlist"
        if (title.lowercase() in setOf("nova playlist", "new playlist")) return null
        val subtitle = flex?.getOrNull(1)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.joinedRunsText(" ")
        val artwork = extractThumbnailUrl(item["thumbnailRenderer"])
            ?: extractThumbnailUrl(item["thumbnail"])
        return MobilePlaylist(id = browseId, title = title, subtitle = subtitle, artworkUrl = artwork)
    }

    private fun isValidPlaylistBrowseId(id: String): Boolean {
        if (id.isEmpty() || id in setOf("VLLM", "LM", "VLSE")) return false
        if (id.startsWith("UC") || id.startsWith("FE") || id.startsWith("MPREb_")) return false
        return true
    }

    private fun extractAlbumsFromElement(el: JsonElement, out: MutableList<MobileAlbum>) {
        when (el) {
            is JsonObject -> {
                el["musicTwoRowItemRenderer"]?.objOrNull()?.let { item ->
                    parseAlbumTwoRow(item)?.let(out::add)
                    return
                }
                el["musicResponsiveListItemRenderer"]?.objOrNull()?.let { item ->
                    parseAlbumResponsive(item)?.let(out::add)
                    return
                }
                el.values.forEach { extractAlbumsFromElement(it, out) }
            }
            is JsonArray -> el.forEach { extractAlbumsFromElement(it, out) }
            else -> {}
        }
    }

    private fun parseAlbumTwoRow(item: JsonObject): MobileAlbum? {
        val browseEp = item["navigationEndpoint"]?.objOrNull()?.get("browseEndpoint")?.objOrNull() ?: return null
        val browseId = browseEp["browseId"]?.strOrNull() ?: return null
        val pageType = browseEp["browseEndpointContextSupportedConfigs"]?.objOrNull()
            ?.get("browseEndpointContextMusicConfig")?.objOrNull()
            ?.get("pageType")?.strOrNull().orEmpty()
        val isAlbum = browseId.startsWith("MPREb_") || browseId.startsWith("OLAK5uy_") || pageType == "MUSIC_PAGE_TYPE_ALBUM"
        if (!isAlbum) return null

        val title = item["title"]?.firstRunText() ?: "Álbum"
        var artist = "Artista"
        var artistId: String? = null
        var year: String? = null
        var albumType: String? = null

        item["subtitle"]?.runsOrNull()?.forEach { rEl ->
            val r = rEl.objOrNull() ?: return@forEach
            val txt = r["text"]?.strOrNull()?.trim().orEmpty()
            if (txt.isEmpty() || txt == "•") return@forEach
            val bid = r.browseIdOrNull()
            val lower = txt.lowercase()
            when {
                bid != null && bid.startsWith("UC") -> {
                    artist = txt
                    artistId = bid
                }
                lower in setOf("álbum", "album", "ep", "single") -> albumType = txt
                txt.length == 4 && txt.all { it.isDigit() } -> year = txt
                artist == "Artista" -> artist = txt
            }
        }

        val artwork = extractThumbnailUrl(item["thumbnailRenderer"]) ?: extractThumbnailUrl(item["thumbnail"])
        return MobileAlbum(
            id = browseId,
            title = title,
            artist = artist,
            artistId = artistId,
            year = year,
            artworkUrl = artwork,
            albumType = albumType,
        )
    }

    private fun parseAlbumResponsive(item: JsonObject): MobileAlbum? {
        val browseEp = item["navigationEndpoint"]?.objOrNull()?.get("browseEndpoint")?.objOrNull() ?: return null
        val browseId = browseEp["browseId"]?.strOrNull() ?: return null
        val pageType = browseEp["browseEndpointContextSupportedConfigs"]?.objOrNull()
            ?.get("browseEndpointContextMusicConfig")?.objOrNull()
            ?.get("pageType")?.strOrNull().orEmpty()
        val isAlbum = browseId.startsWith("MPREb_") || browseId.startsWith("OLAK5uy_") || pageType == "MUSIC_PAGE_TYPE_ALBUM"
        if (!isAlbum) return null

        val flex = item["flexColumns"]?.arrOrNull() ?: return null
        val title = flex.getOrNull(0)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.firstRunText() ?: "Álbum"

        var artist = "Artista"
        var artistId: String? = null
        var year: String? = null
        var albumType: String? = null

        flex.getOrNull(1)?.objOrNull()
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.objOrNull()
            ?.get("text")?.runsOrNull()?.forEach { rEl ->
                val r = rEl.objOrNull() ?: return@forEach
                val txt = r["text"]?.strOrNull()?.trim().orEmpty()
                if (txt.isEmpty() || txt == "•") return@forEach
                val bid = r.browseIdOrNull()
                val lower = txt.lowercase()
                when {
                    bid != null && bid.startsWith("UC") -> {
                        artist = txt
                        artistId = bid
                    }
                    lower in setOf("álbum", "album", "ep", "single") -> albumType = txt
                    txt.length == 4 && txt.all { it.isDigit() } -> year = txt
                    artist == "Artista" -> artist = txt
                }
            }

        val artwork = extractThumbnailUrl(item["thumbnail"])
        return MobileAlbum(
            id = browseId,
            title = title,
            artist = artist,
            artistId = artistId,
            year = year,
            artworkUrl = artwork,
            albumType = albumType,
        )
    }

    private fun extractThumbnailUrl(rendererEl: JsonElement?): String? {
        val obj = rendererEl?.objOrNull() ?: return null
        val thumbs = (obj["musicThumbnailRenderer"]?.objOrNull()
            ?: obj["croppedSquareThumbnailRenderer"]?.objOrNull()
            ?: obj)["thumbnail"]?.objOrNull()?.get("thumbnails")?.arrOrNull()
            ?: obj["thumbnails"]?.arrOrNull()
        val raw = thumbs?.lastOrNull()?.objOrNull()?.get("url")?.strOrNull() ?: return null
        return upgradeArtworkUrl(raw)
    }

    private fun findHeaderRenderer(el: JsonElement): JsonObject? {
        when (el) {
            is JsonObject -> {
                for (key in listOf("musicResponsiveHeaderRenderer", "musicDetailHeaderRenderer")) {
                    el[key]?.objOrNull()?.let { return it }
                }
                for (v in el.values) {
                    findHeaderRenderer(v)?.let { return it }
                }
            }
            is JsonArray -> el.forEach { findHeaderRenderer(it)?.let { found -> return found } }
            else -> {}
        }
        return null
    }

    private fun findMprebId(el: JsonElement): String? {
        when (el) {
            is JsonObject -> {
                val bid = el["browseId"]?.strOrNull()
                if (bid != null && bid.startsWith("MPREb_")) return bid
                for (v in el.values) {
                    findMprebId(v)?.let { return it }
                }
            }
            is JsonArray -> el.forEach { findMprebId(it)?.let { found -> return found } }
            else -> {}
        }
        return null
    }

    private fun findFirstArtistUcId(el: JsonElement): String? {
        when (el) {
            is JsonObject -> {
                val bid = el["browseId"]?.strOrNull()
                if (bid != null && bid.startsWith("UC")) return bid
                for (v in el.values) {
                    findFirstArtistUcId(v)?.let { return it }
                }
            }
            is JsonArray -> el.forEach { findFirstArtistUcId(it)?.let { found -> return found } }
            else -> {}
        }
        return null
    }

    private fun findLyricsBrowseId(el: JsonElement): String? {
        when (el) {
            is JsonObject -> {
                val title = el["title"]?.strOrNull()
                if (title == "Letra" || title == "Lyrics") {
                    el["endpoint"]?.objOrNull()
                        ?.get("browseEndpoint")?.objOrNull()
                        ?.get("browseId")?.strOrNull()?.let { return it }
                }
                for (v in el.values) {
                    findLyricsBrowseId(v)?.let { return it }
                }
            }
            is JsonArray -> el.forEach { findLyricsBrowseId(it)?.let { found -> return found } }
            else -> {}
        }
        return null
    }

    private fun extractShelfLyrics(el: JsonElement): String? {
        when (el) {
            is JsonObject -> {
                el["musicDescriptionShelfRenderer"]?.objOrNull()
                    ?.get("description")?.joinedRunsText("\n")
                    ?.takeIf { it.isNotBlank() }
                    ?.let { return it }
                for (v in el.values) {
                    extractShelfLyrics(v)?.let { return it }
                }
            }
            is JsonArray -> el.forEach { extractShelfLyrics(it)?.let { found -> return found } }
            else -> {}
        }
        return null
    }

    // Helpers JSON enxutos e null-safe
    private fun JsonElement.objOrNull(): JsonObject? = this as? JsonObject
    private fun JsonElement.arrOrNull(): JsonArray? = this as? JsonArray
    private fun JsonElement.strOrNull(): String? = (this as? JsonPrimitive)?.contentOrNull
    private fun JsonElement.intOrNull(): Int? = (this as? JsonPrimitive)?.intOrNull
    private fun JsonElement.longOrNull(): Long? = (this as? JsonPrimitive)?.longOrNull
    private fun JsonElement.runsOrNull(): JsonArray? = objOrNull()?.get("runs")?.arrOrNull()
    private fun JsonElement.firstRunText(): String? =
        runsOrNull()?.firstOrNull()?.objOrNull()?.get("text")?.strOrNull()
            ?: objOrNull()?.get("simpleText")?.strOrNull()

    private fun JsonElement.joinedRunsText(separator: String = ""): String? {
        val runs = runsOrNull()
        if (runs != null) {
            return runs.mapNotNull { it.objOrNull()?.get("text")?.strOrNull() }
                .joinToString(separator)
                .trim()
                .takeIf { it.isNotEmpty() }
        }
        return objOrNull()?.get("simpleText")?.strOrNull()?.trim()?.takeIf { it.isNotEmpty() }
    }

    private fun JsonObject.browseIdOrNull(): String? =
        this["navigationEndpoint"]?.objOrNull()
            ?.get("browseEndpoint")?.objOrNull()
            ?.get("browseId")?.strOrNull()
}
