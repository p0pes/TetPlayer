package com.tetplayer.mobile.data

import android.content.Context
import android.net.Uri
import com.tetplayer.mobile.auth.InternalAuthSession
import com.tetplayer.mobile.network.InnerTubeClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap

object VideoIdValidator {
    fun isValid(videoId: String): Boolean {
        if (videoId.isEmpty() || videoId.length > 64) return false
        return videoId.all { ch ->
            ch in 'a'..'z' || ch in 'A'..'Z' || ch in '0'..'9' || ch == '-' || ch == '_'
        }
    }
}

class OfflineDownloadsManager(context: Context) {
    private val appContext = context.applicationContext
    private val musicDir = File(appContext.filesDir, "music").apply { mkdirs() }
    private val indexFile = File(appContext.filesDir, "offline_downloads_v1.json")
    private val json = Json { ignoreUnknownKeys = true; prettyPrint = false }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val indexMutex = Mutex()
    private val activeIds = ConcurrentHashMap.newKeySet<String>()

    private val _downloadedTracks = MutableStateFlow<List<DownloadedTrackRecord>>(loadIndexSync())
    val downloadedTracks: StateFlow<List<DownloadedTrackRecord>> = _downloadedTracks.asStateFlow()

    private val _activeProgress = MutableStateFlow<Map<String, Int>>(emptyMap())
    val activeProgress: StateFlow<Map<String, Int>> = _activeProgress.asStateFlow()

    fun isDownloaded(videoId: String): Boolean =
        _downloadedTracks.value.any { it.videoId == videoId } && resolveLocalFile(videoId) != null

    fun getOfflineFileUri(videoId: String): String? {
        val file = resolveLocalFile(videoId) ?: return null
        return Uri.fromFile(file).toString()
    }

    private fun resolveLocalFile(videoId: String): File? {
        if (!VideoIdValidator.isValid(videoId)) return null
        val record = _downloadedTracks.value.firstOrNull { it.videoId == videoId }
        val candidates = buildList {
            if (record != null) add(File(musicDir, record.fileName))
            add(File(musicDir, "$videoId.opus"))
            add(File(musicDir, "$videoId.m4a"))
        }
        val canonicalDir = runCatching { musicDir.canonicalFile }.getOrNull() ?: return null
        for (candidate in candidates) {
            val canonicalFile = runCatching { candidate.canonicalFile }.getOrNull() ?: continue
            if (canonicalFile.parentFile == canonicalDir && canonicalFile.isFile && canonicalFile.length() > 0L) {
                return canonicalFile
            }
        }
        return null
    }

    fun downloadTrackAsync(
        track: MobileTrack,
        session: InternalAuthSession,
        onResult: ((Result<DownloadedTrackRecord>) -> Unit)? = null,
    ) {
        scope.launch {
            val res = downloadTrack(track, session)
            if (onResult != null) {
                withContext(Dispatchers.Main) { onResult(res) }
            }
        }
    }

    fun downloadCollectionAsync(
        tracks: List<MobileTrack>,
        session: InternalAuthSession,
    ) {
        scope.launch {
            for (track in tracks) {
                if (!isDownloaded(track.id)) {
                    downloadTrack(track, session)
                }
            }
        }
    }

    suspend fun downloadTrack(
        track: MobileTrack,
        session: InternalAuthSession,
    ): Result<DownloadedTrackRecord> = withContext(Dispatchers.IO) {
        val videoId = track.id.trim()
        if (!VideoIdValidator.isValid(videoId)) {
            return@withContext Result.failure(IllegalArgumentException("ID de faixa inválido."))
        }
        if (!activeIds.add(videoId)) {
            return@withContext Result.failure(IllegalStateException("Download já em andamento."))
        }

        _activeProgress.update { it + (videoId to 0) }
        try {
            val streamInfo = InnerTubeClient.getStreamInfo(session, videoId)
                ?: return@withContext Result.failure(IllegalStateException("Stream indisponível para download."))

            val mime = streamInfo.mimeType ?: "audio/webm; codecs=opus"
            val ext = if (mime.contains("mp4") || mime.contains("m4a") || mime.contains("aac")) "m4a" else "opus"
            val fileName = "$videoId.$ext"
            val destFile = File(musicDir, fileName)
            val tempFile = File(musicDir, "$videoId.$ext.part")

            val canonicalDir = musicDir.canonicalFile
            if (destFile.canonicalFile.parentFile != canonicalDir) {
                return@withContext Result.failure(SecurityException("Caminho de destino inválido."))
            }

            var downloaded = 0L
            var totalBytes = 0L

            FileOutputStream(tempFile).use { out ->
                for (chunkReq in 0 until 64) {
                    val req = Request.Builder()
                        .url(streamInfo.streamUrl)
                        .header("Range", "bytes=$downloaded-")
                        .header("Accept-Encoding", "identity")
                        .header(
                            "User-Agent",
                            "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
                        )
                        .build()

                    var receivedThisTurn = 0L
                    var isPartial = false

                    InnerTubeClient.downloadClient.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful && resp.code != 206) {
                            throw IllegalStateException("HTTP ${resp.code} durante download.")
                        }
                        isPartial = resp.code == 206
                        resp.header("Content-Range")?.let { cr ->
                            val slash = cr.indexOf('/')
                            if (slash > 0) {
                                cr.substring(slash + 1).trim().toLongOrNull()?.let { totalBytes = it }
                            }
                        }
                        if (totalBytes == 0L) {
                            val cl = resp.body?.contentLength() ?: -1L
                            if (cl > 0L) totalBytes = downloaded + cl
                        }

                        val bodyStream = resp.body?.byteStream()
                            ?: throw IllegalStateException("Corpo vazio no download.")
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val read = bodyStream.read(buf)
                            if (read <= 0) break
                            out.write(buf, 0, read)
                            downloaded += read
                            receivedThisTurn += read
                            if (totalBytes > 0L) {
                                val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(1, 99)
                                _activeProgress.update { cur ->
                                    if (cur[videoId] == pct) cur else cur + (videoId to pct)
                                }
                            }
                        }
                    }

                    if (isPartial && totalBytes > 0L && downloaded < totalBytes && receivedThisTurn > 0L) {
                        continue
                    }
                    break
                }
                out.flush()
            }

            if (downloaded <= 0L) {
                tempFile.delete()
                return@withContext Result.failure(IllegalStateException("Arquivo baixado está vazio."))
            }

            if (destFile.exists()) destFile.delete()
            if (!tempFile.renameTo(destFile)) {
                tempFile.copyTo(destFile, overwrite = true)
                tempFile.delete()
            }

            // Limpa outra extensão antiga caso exista
            val otherExt = if (ext == "opus") "m4a" else "opus"
            File(musicDir, "$videoId.$otherExt").delete()

            val record = DownloadedTrackRecord(
                videoId = videoId,
                title = track.title,
                artist = track.artist,
                album = track.album,
                artworkUrl = track.highResArtworkUrl(),
                durationSeconds = track.durationSeconds ?: streamInfo.durationSeconds,
                fileName = fileName,
                fileSizeBytes = downloaded,
                mimeType = mime,
                downloadedAtEpochSec = System.currentTimeMillis() / 1000L,
            )

            indexMutex.withLock {
                val updated = listOf(record) + _downloadedTracks.value.filterNot { it.videoId == videoId }
                saveIndexSync(updated)
                _downloadedTracks.value = updated
            }

            Result.success(record)
        } catch (e: Exception) {
            File(musicDir, "$videoId.opus.part").delete()
            File(musicDir, "$videoId.m4a.part").delete()
            Result.failure(e)
        } finally {
            activeIds.remove(videoId)
            _activeProgress.update { it - videoId }
        }
    }

    fun deleteDownload(videoId: String) {
        if (!VideoIdValidator.isValid(videoId)) return
        scope.launch {
            indexMutex.withLock {
                File(musicDir, "$videoId.opus").delete()
                File(musicDir, "$videoId.m4a").delete()
                val updated = _downloadedTracks.value.filterNot { it.videoId == videoId }
                saveIndexSync(updated)
                _downloadedTracks.value = updated
            }
        }
    }

    private fun loadIndexSync(): List<DownloadedTrackRecord> {
        if (!indexFile.exists()) return emptyList()
        return try {
            val raw = indexFile.readText(Charsets.UTF_8)
            json.decodeFromString(ListSerializer(DownloadedTrackRecord.serializer()), raw)
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun saveIndexSync(records: List<DownloadedTrackRecord>) {
        try {
            val raw = json.encodeToString(ListSerializer(DownloadedTrackRecord.serializer()), records)
            indexFile.writeText(raw, Charsets.UTF_8)
        } catch (_: Exception) {
            // ignore
        }
    }
}
