package com.tetplayer.mobile.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.BitmapDrawable
import android.net.Uri
import android.os.Build
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.BitmapLoader
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import com.tetplayer.mobile.MainActivity
import com.tetplayer.mobile.R
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.network.EngineDirective
import com.tetplayer.mobile.network.MobileSessionCoordinator
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

class PlaybackService : MediaSessionService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var exoPlayer: ExoPlayer? = null
    private var crossfadeIncomingPlayer: ExoPlayer? = null
    private var mediaSession: MediaSession? = null
    private var tickerJob: Job? = null
    private var retryJob: Job? = null
    private var crossfadeJob: Job? = null

    private var activeVideoId: String? = null
    private var activeBaseStreamUrl: String? = null
    private var activeIsStandaloneStream: Boolean = true
    private var activeMetadata: MediaMetadata? = null
    private var activeBaseVolume: Float = 1.0f
    private var streamRetryCount: Int = 0
    private var lastKnownPositionMs: Long = 0L

    // Próxima faixa pré-carregada para Gapless 0ms ou Crossfade equal-power
    private var queuedNextVideoId: String? = null
    private var queuedNextStreamUrl: String? = null
    private var queuedNextMetadata: MediaMetadata? = null
    private var queuedNextMediaItem: MediaItem? = null
    private var crossfadeSeconds: Int = 0

    private val coordinator by lazy { MobileSessionCoordinator.getInstance(applicationContext) }

    @OptIn(UnstableApi::class)
    private fun createExoPlayer(handleAudioFocus: Boolean): ExoPlayer {
        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                /* minBufferMs = */ 15_000,
                /* maxBufferMs = */ 60_000,
                /* bufferForPlaybackMs = */ 900,
                /* bufferForPlaybackAfterRebufferMs = */ 2_000,
            )
            .build()

        // Suporta file:// (downloads offline), https://*.googlevideo.com (standalone) e http://LAN (PC Hub)
        val httpDataSourceFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
            )
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(10_000)
            .setReadTimeoutMs(20_000)

        val mediaSourceFactory = DefaultMediaSourceFactory(this)
            .setDataSourceFactory(DefaultDataSource.Factory(this, httpDataSourceFactory))

        return ExoPlayer.Builder(this)
            .setMediaSourceFactory(mediaSourceFactory)
            .setLoadControl(loadControl)
            .setAudioAttributes(audioAttributes, handleAudioFocus)
            .setHandleAudioBecomingNoisy(handleAudioFocus)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
    }

    private fun buildMediaMetadata(track: MobileTrack): MediaMetadata {
        val builder = MediaMetadata.Builder()
            .setTitle(track.title)
            .setArtist(track.artist)
            .setAlbumTitle(track.album)
        track.highResArtworkUrl()?.let { art ->
            builder.setArtworkUri(Uri.parse(art))
        }
        return builder.build()
    }

    private fun buildMediaItem(track: MobileTrack, streamUrl: String, metadata: MediaMetadata): MediaItem {
        return MediaItem.Builder()
            .setMediaId(track.id)
            .setUri(streamUrl)
            .setMediaMetadata(metadata)
            .build()
    }

    private fun createForwardingPlayer(player: ExoPlayer): ForwardingPlayer {
        return object : ForwardingPlayer(player) {
            override fun getAvailableCommands(): Player.Commands {
                return super.getAvailableCommands()
                    .buildUpon()
                    .add(Player.COMMAND_SEEK_TO_NEXT)
                    .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                    .add(Player.COMMAND_SEEK_TO_PREVIOUS)
                    .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                    .build()
            }

            override fun isCommandAvailable(command: Int): Boolean {
                return when (command) {
                    Player.COMMAND_SEEK_TO_NEXT,
                    Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
                    Player.COMMAND_SEEK_TO_PREVIOUS,
                    Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> true
                    else -> super.isCommandAvailable(command)
                }
            }

            override fun hasNextMediaItem(): Boolean = coordinator.uiState.value.queue.size > 1

            override fun hasPreviousMediaItem(): Boolean = coordinator.uiState.value.queue.size > 1

            override fun seekTo(positionMs: Long) {
                super.seekTo(positionMs)
                coordinator.sendPlaybackCommand("SEEK", positionMs = positionMs.coerceAtLeast(0L))
            }

            override fun seekToNext() {
                coordinator.sendPlaybackCommand("NEXT")
            }

            override fun seekToNextMediaItem() {
                coordinator.sendPlaybackCommand("NEXT")
            }

            override fun seekToPrevious() {
                if (currentPosition > 3000L) {
                    seekTo(0L)
                } else {
                    coordinator.sendPlaybackCommand("PREVIOUS")
                }
            }

            override fun seekToPreviousMediaItem() {
                seekToPrevious()
            }
        }
    }

    private fun attachPrimaryListener(player: ExoPlayer) {
        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (player !== exoPlayer) return
                if (isPlaying) {
                    streamRetryCount = 0
                    startProgressTicker()
                } else {
                    tickerJob?.cancel()
                }
                emitProgressSnapshot()
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                if (player !== exoPlayer) return
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && mediaItem != null) {
                    val transitionedId = mediaItem.mediaId
                    if (transitionedId.isNotBlank() && transitionedId == queuedNextVideoId) {
                        streamRetryCount = 0
                        activeVideoId = transitionedId
                        activeBaseStreamUrl = queuedNextStreamUrl
                        activeMetadata = queuedNextMetadata
                        lastKnownPositionMs = 0L
                        clearQueuedNextState()

                        // Remove a faixa anterior já concluída mantendo a playlist leve com o item atual no índice 0
                        val curIdx = player.currentMediaItemIndex
                        if (curIdx > 0) {
                            player.removeMediaItems(0, curIdx)
                        }
                        coordinator.reportGaplessAutoTransition(transitionedId)
                        emitProgressSnapshot()
                    }
                }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (player !== exoPlayer) return
                emitProgressSnapshot()
                if (playbackState == Player.STATE_ENDED) {
                    streamRetryCount = 0
                    clearQueuedNextState()
                    activeVideoId?.let { vid ->
                        coordinator.reportLocalTrackEnded(vid)
                    }
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                if (player !== exoPlayer) return
                val vid = activeVideoId ?: return
                val baseUrl = activeBaseStreamUrl
                val meta = activeMetadata
                if (streamRetryCount < 2 && meta != null) {
                    val attempt = streamRetryCount + 1
                    streamRetryCount = attempt
                    val resumeAt = player.currentPosition.coerceAtLeast(lastKnownPositionMs).coerceAtLeast(0L)
                    retryJob?.cancel()
                    retryJob = serviceScope.launch {
                        delay(if (attempt == 1) 650L else 1600L)
                        if (activeVideoId != vid || exoPlayer !== player) return@launch

                        val refreshedUrl = if (activeIsStandaloneStream) {
                            coordinator.resolveFreshStandaloneStreamUrl(vid)
                        } else if (baseUrl != null) {
                            if (baseUrl.contains("refresh=1")) baseUrl else "$baseUrl&refresh=1"
                        } else {
                            null
                        }

                        if (!refreshedUrl.isNullOrBlank() && activeVideoId == vid && exoPlayer === player) {
                            activeBaseStreamUrl = refreshedUrl
                            val refreshedItem = MediaItem.Builder()
                                .setMediaId(vid)
                                .setUri(refreshedUrl)
                                .setMediaMetadata(meta)
                                .build()
                            player.setMediaItem(refreshedItem, resumeAt)
                            player.prepare()
                            player.playWhenReady = true
                        } else {
                            coordinator.reportLocalStreamError(
                                videoId = vid,
                                message = "Stream interrompido (${error.errorCodeName}). Toque para reconectar."
                            )
                        }
                    }
                    return
                }

                coordinator.reportLocalStreamError(
                    videoId = vid,
                    message = "Stream interrompido (${error.errorCodeName}). Toque para reconectar."
                )
            }
        })
    }

    @OptIn(UnstableApi::class)
    override fun onCreate() {
        super.onCreate()
        crossfadeSeconds = coordinator.preferences.getCrossfadeSeconds()
        ensurePlaybackNotificationChannel()

        val notificationProvider = DefaultMediaNotificationProvider.Builder(this)
            .setChannelId(NOTIFICATION_CHANNEL_ID)
            .setNotificationId(NOTIFICATION_ID)
            .build()
        notificationProvider.setSmallIcon(R.drawable.ic_notification_music)
        setMediaNotificationProvider(notificationProvider)

        val player = createExoPlayer(handleAudioFocus = true)
        attachPrimaryListener(player)

        val sessionActivityIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val coilBitmapLoader = object : BitmapLoader {
            override fun supportsMimeType(mimeType: String): Boolean = mimeType.startsWith("image/")

            override fun decodeBitmap(data: ByteArray): ListenableFuture<Bitmap> {
                val future = SettableFuture.create<Bitmap>()
                serviceScope.launch(Dispatchers.IO) {
                    val bmp = BitmapFactory.decodeByteArray(data, 0, data.size)
                    if (bmp != null) future.set(bmp)
                    else future.setException(IllegalArgumentException("Falha ao decodificar bitmap da capa"))
                }
                return future
            }

            override fun loadBitmap(uri: Uri): ListenableFuture<Bitmap> {
                val future = SettableFuture.create<Bitmap>()
                serviceScope.launch(Dispatchers.IO) {
                    try {
                        val req = ImageRequest.Builder(applicationContext)
                            .data(uri.toString())
                            .allowHardware(false)
                            .size(512)
                            .build()
                        val res = applicationContext.imageLoader.execute(req)
                        val bmp = (res as? SuccessResult)?.drawable?.let { it as? BitmapDrawable }?.bitmap
                        if (bmp != null) {
                            future.set(bmp.copy(Bitmap.Config.ARGB_8888, false))
                        } else {
                            future.setException(IllegalStateException("Capa indisponível para $uri"))
                        }
                    } catch (t: Throwable) {
                        future.setException(t)
                    }
                }
                return future
            }
        }

        exoPlayer = player
        val session = MediaSession.Builder(this, createForwardingPlayer(player))
            .setSessionActivity(sessionActivityIntent)
            .setBitmapLoader(coilBitmapLoader)
            .build()
        mediaSession = session
        addSession(session)

        observeCoordinatorDirectives()
    }

    private fun ensurePlaybackNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "Reprodução de Música",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Controles do TetPlayer na barra de notificação e tela de bloqueio"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(channel)
        }
    }

    companion object {
        private const val NOTIFICATION_CHANNEL_ID = "tetplayer_media_playback_v1"
        private const val NOTIFICATION_ID = 1042
    }

    private fun clearQueuedNextState() {
        queuedNextVideoId = null
        queuedNextStreamUrl = null
        queuedNextMetadata = null
        queuedNextMediaItem = null
    }

    private fun cancelActiveCrossfade(restorePrimaryVolume: Boolean = true) {
        crossfadeJob?.cancel()
        crossfadeJob = null
        crossfadeIncomingPlayer?.run {
            runCatching { stop() }
            runCatching { release() }
        }
        crossfadeIncomingPlayer = null
        if (restorePrimaryVolume) {
            exoPlayer?.volume = activeBaseVolume
        }
    }

    private fun syncGaplessItemInPrimaryPlayer() {
        val player = exoPlayer ?: return
        if (!activeIsStandaloneStream) return
        val nextItem = queuedNextMediaItem
        val curIdx = player.currentMediaItemIndex
        if (curIdx >= 0 && player.mediaItemCount > curIdx + 1) {
            player.removeMediaItems(curIdx + 1, player.mediaItemCount)
        }
        // Quando crossfade == 0, enfileira nativamente no ExoPlayer para Gapless 0ms real!
        if (crossfadeSeconds == 0 && nextItem != null && player.mediaItemCount > 0) {
            player.addMediaItem(nextItem)
        }
    }

    @OptIn(UnstableApi::class)
    private fun maybeTriggerCrossfade(posMs: Long, durMs: Long) {
        if (crossfadeSeconds <= 0) return
        if (!activeIsStandaloneStream) return
        if (crossfadeJob?.isActive == true) return
        val nextItem = queuedNextMediaItem ?: return
        val nextVid = queuedNextVideoId ?: return
        val nextUrl = queuedNextStreamUrl ?: return
        val nextMeta = queuedNextMetadata ?: return
        val outgoing = exoPlayer ?: return
        if (!outgoing.isPlaying) return

        val fadeMs = crossfadeSeconds * 1000L
        if (durMs <= fadeMs * 2L + 1000L) return
        val remainingMs = durMs - posMs
        if (remainingMs > fadeMs || remainingMs < 600L) return

        val actualFadeMs = remainingMs.coerceIn(800L, fadeMs)
        crossfadeJob = serviceScope.launch {
            val incoming = createExoPlayer(handleAudioFocus = false)
            crossfadeIncomingPlayer = incoming
            val readyDeferred = CompletableDeferred<Boolean>()
            val prepListener = object : Player.Listener {
                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_READY && !readyDeferred.isCompleted) {
                        readyDeferred.complete(true)
                    } else if (playbackState == Player.STATE_ENDED && !readyDeferred.isCompleted) {
                        readyDeferred.complete(false)
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    if (!readyDeferred.isCompleted) readyDeferred.complete(false)
                }
            }
            incoming.addListener(prepListener)
            incoming.volume = 0f
            incoming.setMediaItem(nextItem, 0L)
            incoming.prepare()
            incoming.playWhenReady = true

            val isReady = withTimeoutOrNull(3_000L) { readyDeferred.await() } == true
            incoming.removeListener(prepListener)
            if (!isReady || !isActive || exoPlayer !== outgoing) {
                runCatching { incoming.release() }
                if (crossfadeIncomingPlayer === incoming) crossfadeIncomingPlayer = null
                return@launch
            }

            // Curva equal-power (cos / sin) para transição musical sedosa sem queda de volume no meio
            val steps = (actualFadeMs / 50L).coerceIn(10L, 240L).toInt()
            val stepDelay = (actualFadeMs / steps).coerceAtLeast(35L)
            val baseVol = activeBaseVolume.coerceIn(0f, 1f)

            for (step in 1..steps) {
                if (!isActive || exoPlayer !== outgoing) break
                val t = step.toFloat() / steps.toFloat()
                val outGain = cos(t * (PI / 2.0)).toFloat().coerceIn(0f, 1f)
                val inGain = sin(t * (PI / 2.0)).toFloat().coerceIn(0f, 1f)
                outgoing.volume = baseVol * outGain
                incoming.volume = baseVol * inGain
                delay(stepDelay)
            }

            if (!isActive || exoPlayer !== outgoing) {
                runCatching { incoming.release() }
                if (crossfadeIncomingPlayer === incoming) crossfadeIncomingPlayer = null
                return@launch
            }

            // Promove incoming como player primário na MediaSession sem qualquer corte audível
            incoming.volume = baseVol
            crossfadeIncomingPlayer = null
            exoPlayer = incoming
            attachPrimaryListener(incoming)
            mediaSession?.setPlayer(createForwardingPlayer(incoming))

            runCatching { outgoing.stop() }
            runCatching { outgoing.release() }

            streamRetryCount = 0
            activeVideoId = nextVid
            activeBaseStreamUrl = nextUrl
            activeMetadata = nextMeta
            lastKnownPositionMs = incoming.currentPosition.coerceAtLeast(0L)
            clearQueuedNextState()

            coordinator.reportGaplessAutoTransition(nextVid)
            startProgressTicker()
            emitProgressSnapshot()
        }
    }

    private fun observeCoordinatorDirectives() {
        serviceScope.launch {
            coordinator.engineDirectives.collect { directive ->
                val player = exoPlayer ?: return@collect
                when (directive) {
                    is EngineDirective.LoadAndPlay -> {
                        cancelActiveCrossfade(restorePrimaryVolume = false)
                        clearQueuedNextState()
                        retryJob?.cancel()
                        streamRetryCount = 0
                        activeVideoId = directive.track.id
                        activeBaseStreamUrl = directive.streamUrl
                        activeIsStandaloneStream = directive.isStandaloneStream
                        activeBaseVolume = directive.volume.coerceIn(0f, 1f)
                        lastKnownPositionMs = directive.startPositionMs.coerceAtLeast(0L)

                        val builtMeta = buildMediaMetadata(directive.track)
                        activeMetadata = builtMeta
                        val mediaItem = buildMediaItem(directive.track, directive.streamUrl, builtMeta)

                        player.volume = activeBaseVolume
                        player.setMediaItem(mediaItem, lastKnownPositionMs)
                        player.prepare()
                        player.playWhenReady = directive.playWhenReady
                    }

                    is EngineDirective.QueueNextGapless -> {
                        if (directive.currentTrackId != activeVideoId || !activeIsStandaloneStream) {
                            return@collect
                        }
                        if (queuedNextVideoId == directive.nextTrack.id && queuedNextStreamUrl == directive.nextStreamUrl) {
                            return@collect
                        }
                        val nextMeta = buildMediaMetadata(directive.nextTrack)
                        queuedNextVideoId = directive.nextTrack.id
                        queuedNextStreamUrl = directive.nextStreamUrl
                        queuedNextMetadata = nextMeta
                        queuedNextMediaItem = buildMediaItem(directive.nextTrack, directive.nextStreamUrl, nextMeta)
                        syncGaplessItemInPrimaryPlayer()
                    }

                    EngineDirective.ClearQueuedNext -> {
                        clearQueuedNextState()
                        syncGaplessItemInPrimaryPlayer()
                    }

                    is EngineDirective.SetCrossfade -> {
                        crossfadeSeconds = directive.durationSeconds.coerceIn(0, 12)
                        syncGaplessItemInPrimaryPlayer()
                    }

                    EngineDirective.Play -> player.play()

                    EngineDirective.Pause -> {
                        cancelActiveCrossfade()
                        player.pause()
                    }

                    EngineDirective.Stop -> {
                        cancelActiveCrossfade(restorePrimaryVolume = false)
                        clearQueuedNextState()
                        tickerJob?.cancel()
                        retryJob?.cancel()
                        streamRetryCount = 0
                        activeVideoId = null
                        activeBaseStreamUrl = null
                        activeMetadata = null
                        lastKnownPositionMs = 0L
                        player.stop()
                        player.clearMediaItems()
                    }

                    is EngineDirective.SeekTo -> {
                        cancelActiveCrossfade()
                        player.seekTo(directive.positionMs.coerceAtLeast(0L))
                        emitProgressSnapshot()
                    }

                    is EngineDirective.SetVolume -> {
                        activeBaseVolume = directive.volume.coerceIn(0f, 1f)
                        if (crossfadeJob?.isActive != true) {
                            player.volume = activeBaseVolume
                        }
                    }
                }
            }
        }
    }

    private fun startProgressTicker() {
        tickerJob?.cancel()
        tickerJob = serviceScope.launch {
            while (isActive) {
                emitProgressSnapshot()
                delay(320)
            }
        }
    }

    private fun emitProgressSnapshot() {
        val player = exoPlayer ?: return
        val vid = activeVideoId ?: return
        val dur = player.duration.takeIf { it != C.TIME_UNSET && it > 0 } ?: 0L
        val pos = player.currentPosition.coerceAtLeast(0L)
        if (pos > 0L) {
            lastKnownPositionMs = pos
        }
        val buffering = player.playbackState == Player.STATE_BUFFERING
        coordinator.reportLocalEngineProgress(
            videoId = vid,
            positionMs = pos,
            durationMs = dur,
            isPlaying = player.isPlaying,
            isBuffering = buffering,
        )
        if (dur > 0L && player.isPlaying) {
            maybeTriggerCrossfade(posMs = pos, durMs = dur)
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
        return mediaSession
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = exoPlayer
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        cancelActiveCrossfade(restorePrimaryVolume = false)
        tickerJob?.cancel()
        retryJob?.cancel()
        serviceScope.cancel()
        mediaSession?.run {
            release()
            mediaSession = null
        }
        exoPlayer?.run {
            release()
            exoPlayer = null
        }
        super.onDestroy()
    }
}
