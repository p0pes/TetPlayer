package com.tetplayer.mobile.network

import android.content.Context
import android.content.Intent
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.tetplayer.mobile.auth.MobileAuthManager
import com.tetplayer.mobile.data.BackdropStyle
import com.tetplayer.mobile.data.ConnectionStatus
import com.tetplayer.mobile.data.HubPreferences
import com.tetplayer.mobile.data.LyricsParser
import com.tetplayer.mobile.data.LyricsResponseDto
import com.tetplayer.mobile.data.MiniPlayerQuickAction
import com.tetplayer.mobile.data.MobileLyricsUiState
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.OfflineDownloadsManager
import com.tetplayer.mobile.data.OutputRoute
import com.tetplayer.mobile.data.PlaybackMode
import com.tetplayer.mobile.data.PlayerUiState
import com.tetplayer.mobile.data.ScrubberStyle
import com.tetplayer.mobile.data.SmartShuffle
import com.tetplayer.mobile.service.PlaybackService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

sealed interface EngineDirective {
    data class LoadAndPlay(
        val track: MobileTrack,
        val streamUrl: String,
        val startPositionMs: Long,
        val playWhenReady: Boolean,
        val volume: Float,
        val isStandaloneStream: Boolean,
    ) : EngineDirective

    data class QueueNextGapless(
        val currentTrackId: String,
        val nextTrack: MobileTrack,
        val nextStreamUrl: String,
    ) : EngineDirective

    data object ClearQueuedNext : EngineDirective
    data class SetCrossfade(val durationSeconds: Int) : EngineDirective
    data object Play : EngineDirective
    data object Pause : EngineDirective
    data object Stop : EngineDirective
    data class SeekTo(val positionMs: Long) : EngineDirective
    data class SetVolume(val volume: Float) : EngineDirective
}

sealed interface UndoableAction {
    data class RestoreQueue(
        val queue: List<MobileTrack>,
        val originalQueue: List<MobileTrack>,
        val currentQueueIndex: Int,
        val currentTrack: MobileTrack?,
        val positionMs: Long,
        val wasPlaying: Boolean,
        val isShuffle: Boolean,
        val repeatMode: String,
        val label: String,
    ) : UndoableAction

    data class RestoreLike(
        val track: MobileTrack,
        val wasLiked: Boolean,
    ) : UndoableAction
}

class MobileSessionCoordinator private constructor(context: Context) {
    private val appContext = context.applicationContext
    val preferences = HubPreferences(appContext)
    val authManager = MobileAuthManager(appContext)
    val downloadsManager = OfflineDownloadsManager(appContext)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val json = Json { ignoreUnknownKeys = true }

    private val okHttpClient = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .retryOnConnectionFailure(true)
        .build()

    private val httpApiClient = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    private val _uiState = MutableStateFlow(
        PlayerUiState(
            playbackMode = PlaybackMode.STANDALONE,
            localThemeOverride = preferences.getThemeOverride(),
            auroraEnabled = preferences.isAuroraEnabled(),
            motionCoverEnabled = preferences.isMotionCoverEnabled(),
            backdropStyle = preferences.getBackdropStyle(),
            oledAbyssEnabled = preferences.isOledAbyssEnabled(),
            scrubberStyle = preferences.getScrubberStyle(),
            crossfadeSeconds = preferences.getCrossfadeSeconds(),
            miniPlayerQuickAction = preferences.getMiniPlayerQuickAction(),
            lockPortraitOrientation = preferences.isPortraitLocked(),
        )
    )
    val uiState: StateFlow<PlayerUiState> = _uiState.asStateFlow()

    private val _likedIds = MutableStateFlow<Set<String>>(loadLocalLikedIds())
    val likedIds: StateFlow<Set<String>> = _likedIds.asStateFlow()

    private val _lyricsState = MutableStateFlow<MobileLyricsUiState>(MobileLyricsUiState.Idle)
    val lyricsState: StateFlow<MobileLyricsUiState> = _lyricsState.asStateFlow()
    private val lyricsMemoryCache = LinkedHashMap<String, MobileLyricsUiState.Loaded>(24, 0.75f, true)

    private val _positionMs = MutableStateFlow(0L)
    val positionMs: StateFlow<Long> = _positionMs.asStateFlow()

    private val _sleepTimerState = MutableStateFlow(com.tetplayer.mobile.data.SleepTimerState())
    val sleepTimerState: StateFlow<com.tetplayer.mobile.data.SleepTimerState> = _sleepTimerState.asStateFlow()
    private var sleepTimerJob: Job? = null
    private var preFadeVolume: Float? = null

    private val _engineDirectives = MutableSharedFlow<EngineDirective>(
        replay = 1,
        extraBufferCapacity = 16,
    )
    val engineDirectives: SharedFlow<EngineDirective> = _engineDirectives.asSharedFlow()

    // Fila Original para restaurar ordem ao desativar Shuffle no modo Standalone
    private var standaloneOriginalQueue: List<MobileTrack> = emptyList()
    private val recentlyPlayedIds = ArrayDeque<String>()
    private var pendingUndoAction: UndoableAction? = null
    private var persistQueueJob: Job? = null
    private var standaloneLoadJob: Job? = null
    private var standaloneRadioJob: Job? = null

    private var activeWebSocket: WebSocket? = null
    private var heartbeatJob: Job? = null
    private var reconnectJob: Job? = null
    private var prebufferJob: Job? = null
    private var lyricsFetchJob: Job? = null
    private var manualDisconnect = false
    private var reconnectAttempt = 0
    private var currentHost: String = ""
    private var currentPort: Int = 45825
    private var currentToken: String = ""
    private var currentHubName: String = "TetPlayer PC"
    private var lastLoadedStreamTrackId: String? = null
    private var lastLyricsTrackId: String? = null

    init {
        observeBluetoothRoute()
        restorePersistedStandaloneQueue()
        // Se já estiver autenticado no Google, atualiza avatar/nome em background
        if (authManager.authStatus.value.isAuthenticated) {
            refreshAccountProfile()
        }
    }

    private fun restorePersistedStandaloneQueue() {
        val saved = preferences.loadStandaloneQueueSnapshot() ?: return
        if (saved.queue.isEmpty()) return
        val safeIdx = saved.currentQueueIndex.coerceIn(0, saved.queue.lastIndex)
        val restoredTrack = saved.queue[safeIdx]
        standaloneOriginalQueue = saved.queue
        _uiState.update {
            it.copy(
                playbackMode = PlaybackMode.STANDALONE,
                currentTrack = restoredTrack,
                queue = saved.queue,
                currentQueueIndex = safeIdx,
                isPlaying = false,
                isBuffering = false,
                durationMs = (restoredTrack.durationSeconds ?: 0L) * 1000L,
                isShuffle = saved.isShuffle,
                repeatMode = saved.repeatMode,
            )
        }
    }

    private fun schedulePersistStandaloneQueue() {
        val snap = _uiState.value
        if (snap.playbackMode != PlaybackMode.STANDALONE) return
        persistQueueJob?.cancel()
        persistQueueJob = scope.launch(Dispatchers.IO) {
            delay(350)
            if (snap.queue.isEmpty()) {
                preferences.clearStandaloneQueueSnapshot()
            } else {
                preferences.saveStandaloneQueueSnapshot(
                    queue = snap.queue,
                    currentIndex = snap.currentQueueIndex,
                    isShuffle = snap.isShuffle,
                    repeatMode = snap.repeatMode,
                )
            }
        }
    }

    private fun recordRecentlyPlayed(trackId: String) {
        recentlyPlayedIds.remove(trackId)
        recentlyPlayedIds.addLast(trackId)
        while (recentlyPlayedIds.size > 35) {
            recentlyPlayedIds.removeFirst()
        }
    }

    private fun captureQueueUndoSnapshot(label: String): UndoableAction.RestoreQueue {
        val snap = _uiState.value
        return UndoableAction.RestoreQueue(
            queue = snap.queue,
            originalQueue = standaloneOriginalQueue.ifEmpty { snap.queue },
            currentQueueIndex = snap.currentQueueIndex,
            currentTrack = snap.currentTrack,
            positionMs = _positionMs.value,
            wasPlaying = snap.isPlaying,
            isShuffle = snap.isShuffle,
            repeatMode = snap.repeatMode,
            label = label,
        )
    }

    fun undoLastAction(): String? {
        val action = pendingUndoAction ?: return null
        pendingUndoAction = null
        return when (action) {
            is UndoableAction.RestoreLike -> {
                _likedIds.update { cur ->
                    if (action.wasLiked) cur + action.track.id else cur - action.track.id
                }
                saveLocalLikedIds(_likedIds.value)
                val session = authManager.getInternalSession()
                if (session.isAuthenticated) {
                    scope.launch {
                        InnerTubeClient.setTrackLiked(session, action.track.id, action.wasLiked)
                    }
                }
                if (action.wasLiked) "Restaurada nas Curtidas" else "Curtida desfeita"
            }

            is UndoableAction.RestoreQueue -> {
                standaloneOriginalQueue = action.originalQueue
                val curTrack = _uiState.value.currentTrack
                val restoredTrack = action.currentTrack
                val sameTrackPlaying = curTrack?.id != null && curTrack.id == restoredTrack?.id
                _uiState.update {
                    it.copy(
                        playbackMode = PlaybackMode.STANDALONE,
                        queue = action.queue,
                        currentQueueIndex = action.currentQueueIndex,
                        currentTrack = restoredTrack,
                        isShuffle = action.isShuffle,
                        repeatMode = action.repeatMode,
                        isPlaying = if (restoredTrack == null) false else action.wasPlaying,
                        isBuffering = !sameTrackPlaying && restoredTrack != null && action.wasPlaying,
                        durationMs = (restoredTrack?.durationSeconds ?: 0L) * 1000L,
                        prebufferedTrackId = null,
                        streamErrorMessage = null,
                    )
                }
                schedulePersistStandaloneQueue()
                if (restoredTrack == null) {
                    _engineDirectives.tryEmit(EngineDirective.Stop)
                } else if (!sameTrackPlaying) {
                    _positionMs.value = action.positionMs
                    resetLyricsIfTrackChanged(restoredTrack)
                    loadAndStartStandaloneTrack(
                        track = restoredTrack,
                        startPositionMs = action.positionMs,
                        playWhenReady = action.wasPlaying,
                    )
                } else {
                    scheduleStandaloneNextPrefetch()
                }
                action.label
            }
        }
    }

    fun isNetworkOnline(): Boolean {
        val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun observeBluetoothRoute() {
        val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        val updateBtStatus = {
            val devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            val btDevice = devices.firstOrNull { dev ->
                dev.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                    dev.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        (dev.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            dev.type == AudioDeviceInfo.TYPE_BLE_SPEAKER))
            }
            val btName = try {
                btDevice?.productName?.toString()?.takeIf { it.isNotBlank() }
            } catch (_: SecurityException) {
                null
            }
            _uiState.update {
                it.copy(
                    isBluetoothAudioActive = btDevice != null,
                    bluetoothDeviceName = btName ?: if (btDevice != null) "Fone Bluetooth" else null,
                )
            }
        }
        updateBtStatus()
        audioManager.registerAudioDeviceCallback(
            object : AudioDeviceCallback() {
                override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) = updateBtStatus()
                override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) = updateBtStatus()
            },
            Handler(Looper.getMainLooper())
        )
    }

    // ========================================================================
    // Autenticação Google & Curtidas Standalone
    // ========================================================================

    fun completeGoogleLogin(rawCookies: String): Boolean {
        val saved = authManager.saveSessionFromRawCookies(rawCookies)
        if (saved) {
            refreshAccountProfile()
        }
        return saved
    }

    fun refreshAccountProfile() {
        scope.launch {
            val session = authManager.getInternalSession()
            if (!session.isAuthenticated) return@launch
            val (name, email, avatar) = InnerTubeClient.fetchAccountInfo(session)
            if (name != null || email != null || avatar != null) {
                authManager.updateProfileInfo(name, email, avatar)
            }
        }
    }

    fun logoutGoogle() {
        authManager.logout()
    }

    fun toggleTrackLike(track: MobileTrack): Boolean {
        val currentlyLiked = track.id in _likedIds.value
        val nextLiked = !currentlyLiked
        if (!nextLiked) {
            pendingUndoAction = UndoableAction.RestoreLike(track = track, wasLiked = true)
        }
        _likedIds.update { cur -> if (nextLiked) cur + track.id else cur - track.id }
        saveLocalLikedIds(_likedIds.value)

        val session = authManager.getInternalSession()
        if (session.isAuthenticated) {
            scope.launch {
                InnerTubeClient.setTrackLiked(session, track.id, nextLiked)
            }
        }
        return nextLiked
    }

    private fun loadLocalLikedIds(): Set<String> {
        val sp = appContext.getSharedPreferences("tetplayer_likes", Context.MODE_PRIVATE)
        return sp.getStringSet("liked_ids", emptySet())?.toSet().orEmpty()
    }

    private fun saveLocalLikedIds(ids: Set<String>) {
        val sp = appContext.getSharedPreferences("tetplayer_likes", Context.MODE_PRIVATE)
        sp.edit().putStringSet("liked_ids", ids).apply()
    }

    // ========================================================================
    // MODO 1: Reprodução 100% Independente (Standalone + Offline)
    // ========================================================================

    /**
     * Inicia reprodução Standalone usando SmartShuffle (Fisher-Yates + anti-repetição de artista).
     * Retorna `true` se uma fila anterior distinta com >1 faixa foi substituída (habilitando Undo).
     */
    fun playStandaloneTrackWithQueue(
        track: MobileTrack,
        queue: List<MobileTrack>,
        index: Int,
        shuffleFirst: Boolean = false,
    ): Boolean {
        // Se estava conectado ao PC Hub, desconecta suavemente para assumir controle local
        if (_uiState.value.connectionStatus == ConnectionStatus.CONNECTED) {
            disconnect(clearSaved = false)
        }

        val prevSnap = _uiState.value
        val safeQueue = if (queue.isEmpty()) listOf(track) else queue
        val replacedDistinctQueue = prevSnap.playbackMode == PlaybackMode.STANDALONE &&
            prevSnap.queue.size > 1 &&
            prevSnap.queue.map { it.id } != safeQueue.map { it.id }
        if (replacedDistinctQueue) {
            pendingUndoAction = captureQueueUndoSnapshot("Fila anterior restaurada")
        }

        val shouldShuffle = shuffleFirst || prevSnap.isShuffle
        standaloneOriginalQueue = safeQueue

        val activeQueue = if (shouldShuffle && safeQueue.size > 1) {
            if (shuffleFirst) {
                SmartShuffle.shuffle(
                    tracks = safeQueue,
                    anchorTrack = null,
                    recentlyPlayedIds = recentlyPlayedIds.toSet(),
                )
            } else {
                SmartShuffle.shuffle(
                    tracks = safeQueue,
                    anchorTrack = track,
                    recentlyPlayedIds = recentlyPlayedIds.toSet(),
                )
            }
        } else {
            safeQueue
        }

        val chosenTrack = if (shuffleFirst) activeQueue.first() else track
        val targetIndex = if (shuffleFirst) {
            0
        } else {
            activeQueue.indexOfFirst { it.id == chosenTrack.id }.takeIf { it >= 0 }
                ?: index.coerceIn(0, activeQueue.lastIndex)
        }

        recordRecentlyPlayed(chosenTrack.id)
        _positionMs.value = 0L
        resetLyricsIfTrackChanged(chosenTrack)
        _uiState.update {
            it.copy(
                playbackMode = PlaybackMode.STANDALONE,
                currentTrack = chosenTrack,
                queue = activeQueue,
                currentQueueIndex = targetIndex,
                isShuffle = shouldShuffle,
                isPlaying = true,
                isBuffering = true,
                durationMs = (chosenTrack.durationSeconds ?: 0L) * 1000L,
                prebufferedTrackId = null,
                lastSkipDirection = 1,
                streamErrorMessage = null,
            )
        }
        schedulePersistStandaloneQueue()
        loadAndStartStandaloneTrack(chosenTrack, startPositionMs = 0L, playWhenReady = true)
        return replacedDistinctQueue
    }

    fun playStandaloneNextInQueue(track: MobileTrack): Boolean {
        val cur = _uiState.value
        if (cur.playbackMode != PlaybackMode.STANDALONE || cur.queue.isEmpty()) {
            playStandaloneTrackWithQueue(track, listOf(track), 0)
            return false
        }
        pendingUndoAction = captureQueueUndoSnapshot("Inserção na fila desfeita")
        val insertPos = (cur.currentQueueIndex + 1).coerceIn(0, cur.queue.size)
        val filtered = cur.queue.toMutableList().apply {
            add(insertPos, track)
        }
        standaloneOriginalQueue = standaloneOriginalQueue + track
        _uiState.update { it.copy(queue = filtered, prebufferedTrackId = null) }
        schedulePersistStandaloneQueue()
        scheduleStandaloneNextPrefetch()
        return true
    }

    fun addStandaloneTrackToEnd(track: MobileTrack): Boolean {
        val cur = _uiState.value
        if (cur.playbackMode != PlaybackMode.STANDALONE || cur.queue.isEmpty()) {
            playStandaloneTrackWithQueue(track, listOf(track), 0)
            return false
        }
        pendingUndoAction = captureQueueUndoSnapshot("Adição à fila desfeita")
        val updated = cur.queue + track
        standaloneOriginalQueue = standaloneOriginalQueue + track
        _uiState.update { it.copy(queue = updated) }
        schedulePersistStandaloneQueue()
        if (cur.currentQueueIndex == cur.queue.lastIndex) {
            scheduleStandaloneNextPrefetch()
        }
        return true
    }

    fun removeStandaloneQueueItem(index: Int): MobileTrack? {
        val snap = _uiState.value
        if (snap.playbackMode != PlaybackMode.STANDALONE) return null
        if (index !in snap.queue.indices || index == snap.currentQueueIndex) return null
        val removed = snap.queue[index]
        pendingUndoAction = captureQueueUndoSnapshot("\"${removed.title}\" devolvida à fila")
        val updated = snap.queue.toMutableList().apply { removeAt(index) }
        val newCurrentIdx = if (index < snap.currentQueueIndex) {
            snap.currentQueueIndex - 1
        } else {
            snap.currentQueueIndex
        }
        standaloneOriginalQueue = standaloneOriginalQueue.filterNot { it.id == removed.id }
        val nextChanged = index == snap.currentQueueIndex + 1
        _uiState.update {
            it.copy(
                queue = updated,
                currentQueueIndex = newCurrentIdx,
                prebufferedTrackId = if (nextChanged) null else it.prebufferedTrackId,
            )
        }
        schedulePersistStandaloneQueue()
        if (nextChanged) {
            _engineDirectives.tryEmit(EngineDirective.ClearQueuedNext)
            scheduleStandaloneNextPrefetch()
        }
        return removed
    }

    fun clearStandaloneQueue(): Boolean {
        val snap = _uiState.value
        if (snap.playbackMode != PlaybackMode.STANDALONE || snap.queue.isEmpty()) return false
        pendingUndoAction = captureQueueUndoSnapshot("Fila restaurada (${snap.queue.size} faixas)")
        val current = snap.currentTrack
        if (current != null) {
            // Mantém apenas a faixa em execução para não cortar bruscamente a música que está tocando
            standaloneOriginalQueue = listOf(current)
            _uiState.update {
                it.copy(
                    queue = listOf(current),
                    currentQueueIndex = 0,
                    prebufferedTrackId = null,
                )
            }
            _engineDirectives.tryEmit(EngineDirective.ClearQueuedNext)
        } else {
            standaloneOriginalQueue = emptyList()
            _uiState.update {
                it.copy(
                    queue = emptyList(),
                    currentQueueIndex = -1,
                    prebufferedTrackId = null,
                )
            }
        }
        schedulePersistStandaloneQueue()
        return true
    }

    private fun loadAndStartStandaloneTrack(
        track: MobileTrack,
        startPositionMs: Long,
        playWhenReady: Boolean,
    ) {
        standaloneLoadJob?.cancel()
        standaloneLoadJob = scope.launch {
            val offlineUri = downloadsManager.getOfflineFileUri(track.id)
            if (offlineUri != null) {
                lastLoadedStreamTrackId = track.id
                ensurePlaybackServiceStarted()
                val vol = if (_uiState.value.isMuted) 0f else _uiState.value.volume
                _engineDirectives.tryEmit(
                    EngineDirective.LoadAndPlay(
                        track = track,
                        streamUrl = offlineUri,
                        startPositionMs = startPositionMs,
                        playWhenReady = playWhenReady,
                        volume = vol,
                        isStandaloneStream = true,
                    )
                )
                scheduleStandaloneNextPrefetch()
                return@launch
            }

            if (!isNetworkOnline()) {
                _uiState.update {
                    it.copy(
                        isPlaying = false,
                        isBuffering = false,
                        streamErrorMessage = "Sem internet: baixe esta faixa para ouvir offline.",
                    )
                }
                return@launch
            }

            val streamInfo = InnerTubeClient.getStreamInfo(authManager.getInternalSession(), track.id)
            if (!isActive || _uiState.value.currentTrack?.id != track.id) return@launch

            if (streamInfo == null) {
                _uiState.update {
                    it.copy(
                        isPlaying = false,
                        isBuffering = false,
                        streamErrorMessage = "Não foi possível obter o áudio desta faixa.",
                    )
                }
                return@launch
            }

            lastLoadedStreamTrackId = track.id
            ensurePlaybackServiceStarted()
            val durMs = (streamInfo.durationSeconds ?: track.durationSeconds ?: 0L) * 1000L
            if (durMs > 0L) {
                _uiState.update { it.copy(durationMs = durMs) }
            }
            val vol = if (_uiState.value.isMuted) 0f else _uiState.value.volume
            _engineDirectives.tryEmit(
                EngineDirective.LoadAndPlay(
                    track = track,
                    streamUrl = streamInfo.streamUrl,
                    startPositionMs = startPositionMs,
                    playWhenReady = playWhenReady,
                    volume = vol,
                    isStandaloneStream = true,
                )
            )
            scheduleStandaloneNextPrefetch()
        }
    }

    private fun findNextPlayableStandaloneIndex(snap: PlayerUiState): Int {
        val queue = snap.queue
        val curIdx = snap.currentQueueIndex
        if (queue.isEmpty() || curIdx < 0) return -1
        if (snap.repeatMode == "one") return -1

        val online = isNetworkOnline()
        for (i in (curIdx + 1) until queue.size) {
            if (online || downloadsManager.isDownloaded(queue[i].id)) {
                return i
            }
        }
        if (snap.repeatMode == "all") {
            for (i in 0..curIdx) {
                if (online || downloadsManager.isDownloaded(queue[i].id)) {
                    return i
                }
            }
        }
        return -1
    }

    private fun scheduleStandaloneNextPrefetch() {
        prebufferJob?.cancel()
        val snap = _uiState.value
        if (snap.playbackMode != PlaybackMode.STANDALONE) return
        val currentTrackId = snap.currentTrack?.id ?: return
        val nextIdx = findNextPlayableStandaloneIndex(snap)
        if (nextIdx < 0) {
            _engineDirectives.tryEmit(EngineDirective.ClearQueuedNext)
            return
        }
        val nextTrack = snap.queue[nextIdx]
        prebufferJob = scope.launch {
            // Faixas offline entram imediatamente no ExoPlayer para Gapless 0ms instantâneo
            val offlineUri = downloadsManager.getOfflineFileUri(nextTrack.id)
            if (offlineUri != null) {
                if (!isActive || _uiState.value.currentTrack?.id != currentTrackId) return@launch
                _uiState.update { it.copy(prebufferedTrackId = nextTrack.id) }
                _engineDirectives.tryEmit(
                    EngineDirective.QueueNextGapless(
                        currentTrackId = currentTrackId,
                        nextTrack = nextTrack,
                        nextStreamUrl = offlineUri,
                    )
                )
                return@launch
            }

            delay(1800)
            if (!isActive || _uiState.value.playbackMode != PlaybackMode.STANDALONE) return@launch
            if (_uiState.value.currentTrack?.id != currentTrackId) return@launch
            if (isNetworkOnline()) {
                val info = InnerTubeClient.getStreamInfo(authManager.getInternalSession(), nextTrack.id)
                if (info != null && _uiState.value.currentTrack?.id == currentTrackId) {
                    _uiState.update { it.copy(prebufferedTrackId = nextTrack.id) }
                    _engineDirectives.tryEmit(
                        EngineDirective.QueueNextGapless(
                            currentTrackId = currentTrackId,
                            nextTrack = nextTrack,
                            nextStreamUrl = info.streamUrl,
                        )
                    )
                }
            }
        }
    }

    /**
     * Chamado pelo PlaybackService quando o ExoPlayer avança nativamente (Gapless 0ms ou Crossfade)
     * para a próxima faixa já pré-carregada, evitando recarregar o stream do zero.
     */
    fun reportGaplessAutoTransition(nextTrackId: String) {
        val snap = _uiState.value
        if (snap.playbackMode != PlaybackMode.STANDALONE) return

        val timer = _sleepTimerState.value
        if (timer.isActive && timer.endOfTrack) {
            _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState()
            _engineDirectives.tryEmit(EngineDirective.Pause)
            _uiState.update { it.copy(isPlaying = false, isBuffering = false) }
            return
        }

        val nextIdx = findNextPlayableStandaloneIndex(snap)
        val matchedIdx = if (nextIdx >= 0 && snap.queue.getOrNull(nextIdx)?.id == nextTrackId) {
            nextIdx
        } else {
            snap.queue.indexOfFirst { it.id == nextTrackId }
        }
        val nextTrack = snap.queue.getOrNull(matchedIdx) ?: return

        lastLoadedStreamTrackId = nextTrack.id
        recordRecentlyPlayed(nextTrack.id)
        _positionMs.value = 0L
        resetLyricsIfTrackChanged(nextTrack)
        _uiState.update {
            it.copy(
                currentTrack = nextTrack,
                currentQueueIndex = matchedIdx,
                isPlaying = true,
                isBuffering = false,
                durationMs = (nextTrack.durationSeconds ?: 0L) * 1000L,
                prebufferedTrackId = null,
                lastSkipDirection = 1,
                streamErrorMessage = null,
            )
        }
        schedulePersistStandaloneQueue()
        scheduleStandaloneNextPrefetch()
    }

    suspend fun resolveFreshStandaloneStreamUrl(videoId: String): String? {
        downloadsManager.getOfflineFileUri(videoId)?.let { return it }
        InnerTubeClient.invalidateStreamCache(videoId)
        return InnerTubeClient.getStreamInfo(
            authManager.getInternalSession(),
            videoId,
            forceRefresh = true
        )?.streamUrl
    }

    private fun advanceStandaloneQueue(isManual: Boolean) {
        val snap = _uiState.value
        val queue = snap.queue
        val curIdx = snap.currentQueueIndex
        if (queue.isEmpty() || curIdx < 0) return

        if (!isManual && snap.repeatMode == "one") {
            _positionMs.value = 0L
            _engineDirectives.tryEmit(EngineDirective.SeekTo(0L))
            _engineDirectives.tryEmit(EngineDirective.Play)
            return
        }

        val online = isNetworkOnline()
        var nextIndex = -1
        for (i in (curIdx + 1) until queue.size) {
            if (online || downloadsManager.isDownloaded(queue[i].id)) {
                nextIndex = i
                break
            }
        }
        if (nextIndex == -1 && snap.repeatMode == "all") {
            for (i in 0..curIdx) {
                if (online || downloadsManager.isDownloaded(queue[i].id)) {
                    nextIndex = i
                    break
                }
            }
        }

        if (nextIndex >= 0) {
            playStandaloneQueueIndex(nextIndex, direction = 1)
            return
        }

        // Autoplay Rádio Infinita no Modo Standalone
        val seedTrack = snap.currentTrack
        if (snap.isAutoplayRadio && online && seedTrack != null) {
            standaloneRadioJob?.cancel()
            _uiState.update { it.copy(isBuffering = true) }
            standaloneRadioJob = scope.launch {
                val radioTracks = InnerTubeClient.getRadioTracks(
                    authManager.getInternalSession(),
                    seedTrack.id
                ).getOrElse { emptyList() }

                val existingIds = _uiState.value.queue.map { it.id }.toSet()
                val uniqueNew = radioTracks.filterNot { it.id in existingIds }
                if (uniqueNew.isNotEmpty()) {
                    val newStartIdx = _uiState.value.queue.size
                    val updatedQueue = _uiState.value.queue + uniqueNew
                    standaloneOriginalQueue = standaloneOriginalQueue + uniqueNew
                    _uiState.update { it.copy(queue = updatedQueue) }
                    playStandaloneQueueIndex(newStartIdx, direction = 1)
                } else {
                    _uiState.update { it.copy(isPlaying = false, isBuffering = false) }
                }
            }
        } else {
            _uiState.update { it.copy(isPlaying = false, isBuffering = false) }
        }
    }

    private fun previousStandaloneQueue() {
        val snap = _uiState.value
        if (_positionMs.value > 3000L) {
            _positionMs.value = 0L
            _engineDirectives.tryEmit(EngineDirective.SeekTo(0L))
            return
        }
        val online = isNetworkOnline()
        for (i in (snap.currentQueueIndex - 1) downTo 0) {
            if (online || downloadsManager.isDownloaded(snap.queue[i].id)) {
                playStandaloneQueueIndex(i, direction = -1)
                return
            }
        }
        if (snap.repeatMode == "all" && snap.queue.isNotEmpty()) {
            playStandaloneQueueIndex(snap.queue.lastIndex, direction = -1)
        }
    }

    private fun playStandaloneQueueIndex(index: Int, direction: Int = 1) {
        val queue = _uiState.value.queue
        val track = queue.getOrNull(index) ?: return
        recordRecentlyPlayed(track.id)
        _positionMs.value = 0L
        resetLyricsIfTrackChanged(track)
        _uiState.update {
            it.copy(
                currentTrack = track,
                currentQueueIndex = index,
                isPlaying = true,
                isBuffering = true,
                durationMs = (track.durationSeconds ?: 0L) * 1000L,
                prebufferedTrackId = null,
                lastSkipDirection = direction,
                streamErrorMessage = null,
            )
        }
        schedulePersistStandaloneQueue()
        loadAndStartStandaloneTrack(track, startPositionMs = 0L, playWhenReady = true)
    }

    private fun resetLyricsIfTrackChanged(track: MobileTrack?) {
        if (track?.id != lastLyricsTrackId) {
            lastLyricsTrackId = track?.id
            _lyricsState.value = if (track == null) {
                MobileLyricsUiState.Idle
            } else {
                lyricsMemoryCache[track.id] ?: MobileLyricsUiState.Idle
            }
        }
    }

    // ========================================================================
    // MODO 2: Conexão com o Desktop Hub (PC Sync)
    // ========================================================================

    fun connect(
        hostName: String,
        ipAddress: String,
        port: Int,
        token: String,
        saveOnSuccess: Boolean = true,
    ) {
        val cleanIp = ipAddress.trim()
        val cleanToken = token.trim().uppercase()
        if (!PairingUriParser.isAllowedLanHost(cleanIp)) {
            _uiState.update {
                it.copy(
                    connectionStatus = ConnectionStatus.DISCONNECTED,
                    connectionError = "Endereço inválido. Use um IP da rede local Wi-Fi (ex: 192.168.x.x).",
                )
            }
            return
        }
        if (cleanToken.isEmpty()) {
            _uiState.update {
                it.copy(
                    connectionStatus = ConnectionStatus.AUTH_FAILED,
                    connectionError = "Informe o código de pareamento exibido no PC.",
                )
            }
            return
        }

        standaloneLoadJob?.cancel()
        standaloneRadioJob?.cancel()
        _engineDirectives.tryEmit(EngineDirective.Stop)

        manualDisconnect = false
        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        activeWebSocket?.cancel()

        currentHubName = hostName.trim().ifEmpty { "TetPlayer PC" }
        currentHost = cleanIp
        currentPort = port
        currentToken = cleanToken
        lastLoadedStreamTrackId = null

        if (saveOnSuccess) {
            preferences.saveConnection(currentHubName, currentHost, currentPort, currentToken)
        }

        openSocket(isReconnect = false)
    }

    private fun openSocket(isReconnect: Boolean) {
        _uiState.update {
            it.copy(
                connectionStatus = if (isReconnect) ConnectionStatus.RECONNECTING else ConnectionStatus.CONNECTING,
                connectionError = null,
                connectedHubName = currentHubName,
                connectedHubAddress = "$currentHost:$currentPort",
            )
        }

        val deviceLabel = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifEmpty { "Android" }
        val encodedDevice = URLEncoder.encode(deviceLabel, "UTF-8")
        val encodedToken = URLEncoder.encode(currentToken, "UTF-8")
        val wsUrl = "ws://$currentHost:$currentPort/ws?token=$encodedToken&device=$encodedDevice"

        val request = Request.Builder().url(wsUrl).build()
        activeWebSocket = okHttpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                scope.launch {
                    reconnectAttempt = 0
                    preferences.saveConnection(currentHubName, currentHost, currentPort, currentToken)
                    _uiState.update {
                        it.copy(
                            playbackMode = PlaybackMode.PC_HUB,
                            connectionStatus = ConnectionStatus.CONNECTED,
                            connectionError = null,
                        )
                    }
                    sendJson(
                        buildJsonObject {
                            put("type", "AUTH_HELLO")
                            put("deviceName", deviceLabel)
                            put("protocolVersion", 1)
                        }
                    )
                    startHeartbeatLoop()
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                scope.launch { handleIncomingWsMessage(text) }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                scope.launch {
                    heartbeatJob?.cancel()
                    if (!manualDisconnect) {
                        scheduleReconnect("Conexão encerrada pelo Hub.")
                    }
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                scope.launch {
                    heartbeatJob?.cancel()
                    if (response?.code == 401) {
                        manualDisconnect = true
                        _engineDirectives.tryEmit(EngineDirective.Stop)
                        _uiState.update {
                            it.copy(
                                playbackMode = PlaybackMode.STANDALONE,
                                connectionStatus = ConnectionStatus.AUTH_FAILED,
                                connectionError = "Código de pareamento inválido ou renovado no PC.",
                            )
                        }
                        return@launch
                    }
                    if (!manualDisconnect) {
                        scheduleReconnect("Sem resposta de $currentHost:$currentPort. Verifique o Wi-Fi.")
                    }
                }
            }
        })
    }

    private fun startHeartbeatLoop() {
        heartbeatJob?.cancel()
        heartbeatJob = scope.launch {
            while (isActive && _uiState.value.connectionStatus == ConnectionStatus.CONNECTED) {
                sendJson(
                    buildJsonObject {
                        put("type", "PING")
                        put("clientTime", System.currentTimeMillis())
                    }
                )
                delay(5000)
            }
        }
    }

    private fun scheduleReconnect(reason: String) {
        if (manualDisconnect || currentHost.isEmpty() || currentToken.isEmpty()) return
        reconnectJob?.cancel()
        reconnectJob = scope.launch {
            val backoffMs = (1000L shl reconnectAttempt.coerceAtMost(3)).coerceAtMost(8000L)
            reconnectAttempt += 1
            _uiState.update {
                it.copy(
                    connectionStatus = ConnectionStatus.RECONNECTING,
                    connectionError = reason,
                )
            }
            delay(backoffMs)
            if (!manualDisconnect) {
                openSocket(isReconnect = true)
            }
        }
    }

    fun disconnect(clearSaved: Boolean = false) {
        manualDisconnect = true
        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        prebufferJob?.cancel()
        lyricsFetchJob?.cancel()
        activeWebSocket?.close(1000, "User disconnected")
        activeWebSocket = null
        lastLoadedStreamTrackId = null
        _engineDirectives.tryEmit(EngineDirective.Stop)
        if (clearSaved) {
            preferences.clearSavedConnection()
        }
        _uiState.update {
            it.copy(
                playbackMode = PlaybackMode.STANDALONE,
                connectionStatus = ConnectionStatus.DISCONNECTED,
                connectionError = null,
                streamErrorMessage = null,
                prebufferedTrackId = null,
                latencyMs = null,
                isPlaying = false,
            )
        }
    }

    private fun handleIncomingWsMessage(rawText: String) {
        val obj = try {
            json.parseToJsonElement(rawText).jsonObject
        } catch (_: Exception) {
            return
        }
        when (obj["type"]?.jsonPrimitive?.content) {
            "PONG" -> {
                val clientTime = obj["clientTime"]?.jsonPrimitive?.longOrNull ?: return
                val rtt = (System.currentTimeMillis() - clientTime).coerceAtLeast(1L)
                _uiState.update { it.copy(latencyMs = rtt) }
            }
            "TOKEN_ROTATED" -> {
                manualDisconnect = true
                activeWebSocket?.cancel()
                _engineDirectives.tryEmit(EngineDirective.Stop)
                _uiState.update {
                    it.copy(
                        playbackMode = PlaybackMode.STANDALONE,
                        connectionStatus = ConnectionStatus.AUTH_FAILED,
                        connectionError = "O código de pareamento foi renovado no PC. Conecte novamente.",
                    )
                }
            }
            "SYNC_STATE" -> applySyncState(obj)
            "PLAY_TRACK" -> applyPlayTrack(obj)
            "REMOTE_COMMAND" -> applyRemoteCommand(obj)
        }
    }

    private fun applySyncState(obj: JsonObject) {
        val track = obj["track"]?.takeIf { it.toString() != "null" }?.let {
            runCatching { json.decodeFromJsonElement(MobileTrack.serializer(), it) }.getOrNull()
        }
        val queue = obj["queue"]?.jsonArray?.mapNotNull { el ->
            runCatching { json.decodeFromJsonElement(MobileTrack.serializer(), el) }.getOrNull()
        }.orEmpty()
        val queueIdx = obj["currentQueueIndex"]?.jsonPrimitive?.intOrNull ?: -1
        val isPlaying = obj["isPlaying"]?.jsonPrimitive?.booleanOrNull ?: false
        val posMs = obj["positionMs"]?.jsonPrimitive?.longOrNull ?: 0L
        val durMs = obj["durationMs"]?.jsonPrimitive?.longOrNull
            ?: ((track?.durationSeconds ?: 0L) * 1000L)
        val vol = (obj["volume"]?.jsonPrimitive?.doubleOrNull ?: 0.8).toFloat().coerceIn(0f, 1f)
        val isMuted = obj["isMuted"]?.jsonPrimitive?.booleanOrNull ?: false
        val isShuffle = obj["isShuffle"]?.jsonPrimitive?.booleanOrNull ?: false
        val repeatMode = obj["repeatMode"]?.jsonPrimitive?.content ?: "off"
        val accentTheme = obj["accentTheme"]?.jsonPrimitive?.content ?: "ruby"
        val route = OutputRoute.fromWire(obj["outputRoute"]?.jsonPrimitive?.content)

        val prevRoute = _uiState.value.outputRoute
        val prevTrackId = _uiState.value.currentTrack?.id
        _uiState.update {
            it.copy(
                playbackMode = PlaybackMode.PC_HUB,
                currentTrack = track,
                queue = queue,
                currentQueueIndex = queueIdx,
                isPlaying = if (route == OutputRoute.LOCAL_PC) isPlaying else it.isPlaying || isPlaying,
                durationMs = durMs,
                volume = vol,
                isMuted = isMuted,
                isShuffle = isShuffle,
                repeatMode = repeatMode,
                hubAccentTheme = accentTheme,
                outputRoute = route,
                streamErrorMessage = if (track?.id != prevTrackId) null else it.streamErrorMessage,
            )
        }

        resetLyricsIfTrackChanged(track)

        if (route == OutputRoute.LOCAL_PC) {
            _positionMs.value = posMs
            prebufferJob?.cancel()
            if (prevRoute == OutputRoute.MOBILE_PHONE) {
                lastLoadedStreamTrackId = null
                _engineDirectives.tryEmit(EngineDirective.Stop)
            }
        } else if (track != null) {
            if (lastLoadedStreamTrackId != track.id) {
                startStreamOnMobileFromHub(
                    track = track,
                    startPositionMs = posMs,
                    playWhenReady = isPlaying,
                    volume = if (isMuted) 0f else vol,
                )
            }
            scheduleHubNextTrackPrebuffer(queue, queueIdx, repeatMode)
        }
    }

    private fun applyPlayTrack(obj: JsonObject) {
        val track = obj["track"]?.let {
            runCatching { json.decodeFromJsonElement(MobileTrack.serializer(), it) }.getOrNull()
        } ?: return
        val posMs = obj["positionMs"]?.jsonPrimitive?.longOrNull ?: 0L
        val durMs = obj["durationMs"]?.jsonPrimitive?.longOrNull
            ?: ((track.durationSeconds ?: 0L) * 1000L)
        val isPlaying = obj["isPlaying"]?.jsonPrimitive?.booleanOrNull ?: true
        val route = OutputRoute.fromWire(obj["outputRoute"]?.jsonPrimitive?.content)
        val theme = obj["accentTheme"]?.jsonPrimitive?.content ?: _uiState.value.hubAccentTheme

        resetLyricsIfTrackChanged(track)
        _uiState.update {
            it.copy(
                playbackMode = PlaybackMode.PC_HUB,
                currentTrack = track,
                durationMs = durMs,
                isPlaying = isPlaying,
                outputRoute = route,
                hubAccentTheme = theme,
            )
        }
        _positionMs.value = posMs

        if (route == OutputRoute.MOBILE_PHONE) {
            val effectiveVol = if (_uiState.value.isMuted) 0f else _uiState.value.volume
            startStreamOnMobileFromHub(track, posMs, isPlaying, effectiveVol)
            val snap = _uiState.value
            scheduleHubNextTrackPrebuffer(snap.queue, snap.currentQueueIndex, snap.repeatMode)
        }
    }

    private fun applyRemoteCommand(obj: JsonObject) {
        if (_uiState.value.playbackMode != PlaybackMode.PC_HUB) return
        if (_uiState.value.outputRoute != OutputRoute.MOBILE_PHONE) return
        when (obj["action"]?.jsonPrimitive?.content) {
            "PLAY" -> _engineDirectives.tryEmit(EngineDirective.Play)
            "PAUSE" -> _engineDirectives.tryEmit(EngineDirective.Pause)
            "STOP" -> {
                lastLoadedStreamTrackId = null
                _engineDirectives.tryEmit(EngineDirective.Stop)
            }
            "SEEK" -> {
                val pos = obj["positionMs"]?.jsonPrimitive?.longOrNull ?: return
                _positionMs.value = pos
                _engineDirectives.tryEmit(EngineDirective.SeekTo(pos))
            }
            "SET_VOLUME" -> {
                val vol = (obj["volume"]?.jsonPrimitive?.doubleOrNull ?: return).toFloat().coerceIn(0f, 1f)
                _engineDirectives.tryEmit(EngineDirective.SetVolume(vol))
            }
        }
    }

    private fun startStreamOnMobileFromHub(
        track: MobileTrack,
        startPositionMs: Long,
        playWhenReady: Boolean,
        volume: Float,
    ) {
        lastLoadedStreamTrackId = track.id
        ensurePlaybackServiceStarted()
        val encodedToken = URLEncoder.encode(currentToken, "UTF-8")
        val streamUrl = "http://$currentHost:$currentPort/stream/${track.id}?token=$encodedToken"
        _engineDirectives.tryEmit(
            EngineDirective.LoadAndPlay(
                track = track,
                streamUrl = streamUrl,
                startPositionMs = startPositionMs,
                playWhenReady = playWhenReady,
                volume = volume,
                isStandaloneStream = false,
            )
        )
    }

    private fun scheduleHubNextTrackPrebuffer(
        queue: List<MobileTrack>,
        currentIndex: Int,
        repeatMode: String,
    ) {
        if (queue.isEmpty() || currentIndex < 0) return
        val nextTrack = when {
            currentIndex + 1 < queue.size -> queue[currentIndex + 1]
            repeatMode == "all" -> queue.firstOrNull()
            else -> null
        } ?: return

        if (_uiState.value.prebufferedTrackId == nextTrack.id) return

        prebufferJob?.cancel()
        prebufferJob = scope.launch {
            delay(3000)
            if (!isActive || _uiState.value.playbackMode != PlaybackMode.PC_HUB) return@launch
            if (_uiState.value.outputRoute != OutputRoute.MOBILE_PHONE) return@launch
            if (currentHost.isBlank() || currentToken.isBlank()) return@launch

            val encodedToken = URLEncoder.encode(currentToken, "UTF-8")
            val warmUrl = "http://$currentHost:$currentPort/stream/${nextTrack.id}?token=$encodedToken&warm=1"
            val ok = withContext(Dispatchers.IO) {
                try {
                    val req = Request.Builder().url(warmUrl).head().build()
                    httpApiClient.newCall(req).execute().use { resp -> resp.isSuccessful }
                } catch (_: Exception) {
                    false
                }
            }
            if (ok) {
                _uiState.update { it.copy(prebufferedTrackId = nextTrack.id) }
            }
        }
    }

    private fun ensurePlaybackServiceStarted() {
        val intent = Intent(appContext, PlaybackService::class.java)
        try {
            // Media3 MediaSessionService promove a si mesmo para Foreground assim que o ExoPlayer
            // inicia a reprodução; usar startService() evita ForegroundServiceDidNotStartInTimeException
            // no Android 14–16 enquanto o stream InnerTube ainda está resolvendo/bufferizando.
            appContext.startService(intent)
        } catch (_: IllegalStateException) {
            try {
                ContextCompat.startForegroundService(appContext, intent)
            } catch (_: Exception) {
                // ignore
            }
        } catch (_: Exception) {
            // ignore
        }
    }

    // ========================================================================
    // Letras Unificadas (Standalone LRCLIB/YTM ou PC Hub)
    // ========================================================================

    fun loadLyricsForCurrentTrack(forceRefresh: Boolean = false) {
        val snap = _uiState.value
        val track = snap.currentTrack ?: run {
            _lyricsState.value = MobileLyricsUiState.Empty
            return
        }

        if (!forceRefresh) {
            lyricsMemoryCache[track.id]?.let { cached ->
                _lyricsState.value = cached
                return
            }
        }

        lyricsFetchJob?.cancel()
        _lyricsState.value = MobileLyricsUiState.Loading
        val requestedId = track.id

        lyricsFetchJob = scope.launch {
            val result = if (snap.playbackMode == PlaybackMode.PC_HUB && currentHost.isNotBlank()) {
                withContext(Dispatchers.IO) {
                    try {
                        val encToken = URLEncoder.encode(currentToken, "UTF-8")
                        val encTitle = URLEncoder.encode(track.title, "UTF-8")
                        val encArtist = URLEncoder.encode(track.artist, "UTF-8")
                        val refreshParam = if (forceRefresh) "&refresh=1" else ""
                        val url = "http://$currentHost:$currentPort/lyrics/${track.id}?token=$encToken&title=$encTitle&artist=$encArtist$refreshParam"
                        val req = Request.Builder().url(url).get().build()
                        httpApiClient.newCall(req).execute().use { resp ->
                            if (!resp.isSuccessful) {
                                return@withContext MobileLyricsUiState.Error("Falha ao obter letras no Hub (HTTP ${resp.code}).")
                            }
                            val dto = json.decodeFromString(LyricsResponseDto.serializer(), resp.body?.string().orEmpty())
                            dtoToUiState(requestedId, dto)
                        }
                    } catch (_: Exception) {
                        MobileLyricsUiState.Error("Falha de rede ao consultar letras.")
                    }
                }
            } else {
                try {
                    val dto = InnerTubeClient.fetchLyrics(
                        authManager.getInternalSession(),
                        track.title,
                        track.artist,
                        track.id,
                    )
                    dtoToUiState(requestedId, dto)
                } catch (_: Exception) {
                    MobileLyricsUiState.Error("Sem conexão para buscar letras desta música.")
                }
            }

            if (_uiState.value.currentTrack?.id == requestedId) {
                if (result is MobileLyricsUiState.Loaded) {
                    if (lyricsMemoryCache.size >= 24) {
                        lyricsMemoryCache.keys.firstOrNull()?.let(lyricsMemoryCache::remove)
                    }
                    lyricsMemoryCache[requestedId] = result
                }
                _lyricsState.value = result
            }
        }
    }

    private fun dtoToUiState(trackId: String, dto: LyricsResponseDto): MobileLyricsUiState {
        val syncedLines = LyricsParser.parseLrc(dto.synced)
        val plain = dto.plain?.trim()?.takeIf { it.isNotEmpty() }
        return if (syncedLines.isEmpty() && plain == null) {
            MobileLyricsUiState.Empty
        } else {
            MobileLyricsUiState.Loaded(
                trackId = trackId,
                syncedLines = syncedLines,
                plainText = plain,
                source = dto.source,
            )
        }
    }

    // ========================================================================
    // Comandos Unificados (UI Mobile + Botões Físicos Bluetooth AVRCP)
    // ========================================================================

    fun sendPlaybackCommand(
        action: String,
        positionMs: Long? = null,
        volume: Float? = null,
        queueIndex: Int? = null,
    ) {
        val snap = _uiState.value

        // Modo Standalone: executa 100% localmente no celular!
        if (snap.playbackMode == PlaybackMode.STANDALONE) {
            when (action) {
                "PLAY" -> _engineDirectives.tryEmit(EngineDirective.Play)
                "PAUSE" -> _engineDirectives.tryEmit(EngineDirective.Pause)
                "TOGGLE" -> {
                    if (snap.isPlaying) _engineDirectives.tryEmit(EngineDirective.Pause)
                    else if (lastLoadedStreamTrackId == snap.currentTrack?.id && snap.currentTrack != null) {
                        _engineDirectives.tryEmit(EngineDirective.Play)
                    } else if (snap.currentTrack != null) {
                        loadAndStartStandaloneTrack(snap.currentTrack, _positionMs.value, true)
                    }
                }
                "NEXT" -> advanceStandaloneQueue(isManual = true)
                "PREVIOUS" -> previousStandaloneQueue()
                "SEEK" -> if (positionMs != null) {
                    _positionMs.value = positionMs
                    _engineDirectives.tryEmit(EngineDirective.SeekTo(positionMs))
                }
                "SET_VOLUME" -> if (volume != null) {
                    val v = volume.coerceIn(0f, 1f)
                    _uiState.update { it.copy(volume = v, isMuted = v <= 0f) }
                    _engineDirectives.tryEmit(EngineDirective.SetVolume(v))
                }
                "SELECT_QUEUE_INDEX" -> if (queueIndex != null) {
                    val dir = if (queueIndex < snap.currentQueueIndex) -1 else 1
                    playStandaloneQueueIndex(queueIndex, direction = dir)
                }
                "TOGGLE_SHUFFLE" -> toggleStandaloneShuffle()
                "CYCLE_REPEAT" -> {
                    val nextRepeat = when (snap.repeatMode) {
                        "off" -> "all"
                        "all" -> "one"
                        else -> "off"
                    }
                    _uiState.update { it.copy(repeatMode = nextRepeat) }
                    schedulePersistStandaloneQueue()
                    scheduleStandaloneNextPrefetch()
                }
            }
            return
        }

        // Modo PC Hub: responde localmente quando o áudio está no celular e sincroniza via WS
        if (snap.outputRoute == OutputRoute.MOBILE_PHONE) {
            when (action) {
                "PLAY" -> _engineDirectives.tryEmit(EngineDirective.Play)
                "PAUSE" -> _engineDirectives.tryEmit(EngineDirective.Pause)
                "TOGGLE" -> {
                    if (snap.isPlaying) _engineDirectives.tryEmit(EngineDirective.Pause)
                    else _engineDirectives.tryEmit(EngineDirective.Play)
                }
                "SEEK" -> if (positionMs != null) {
                    _positionMs.value = positionMs
                    _engineDirectives.tryEmit(EngineDirective.SeekTo(positionMs))
                }
                "SET_VOLUME" -> if (volume != null) {
                    _uiState.update { it.copy(volume = volume, isMuted = volume <= 0f) }
                    _engineDirectives.tryEmit(EngineDirective.SetVolume(volume))
                }
            }
        }

        sendJson(
            buildJsonObject {
                put("type", "PLAYBACK_COMMAND")
                put("action", action)
                if (positionMs != null) put("positionMs", positionMs)
                if (volume != null) put("volume", volume.toDouble())
                if (queueIndex != null) put("queueIndex", queueIndex)
            }
        )
    }

    private fun toggleStandaloneShuffle() {
        val snap = _uiState.value
        val nextShuffle = !snap.isShuffle
        val curTrack = snap.currentTrack
        if (snap.queue.size <= 1 || curTrack == null) {
            _uiState.update { it.copy(isShuffle = nextShuffle) }
            schedulePersistStandaloneQueue()
            return
        }
        if (nextShuffle) {
            standaloneOriginalQueue = snap.queue
            val shuffled = SmartShuffle.shuffle(
                tracks = snap.queue,
                anchorTrack = curTrack,
                recentlyPlayedIds = recentlyPlayedIds.toSet(),
            )
            _uiState.update {
                it.copy(
                    isShuffle = true,
                    queue = shuffled,
                    currentQueueIndex = 0,
                    prebufferedTrackId = null,
                )
            }
        } else {
            val base = standaloneOriginalQueue.ifEmpty { snap.queue }
            val idx = base.indexOfFirst { it.id == curTrack.id }.coerceAtLeast(0)
            _uiState.update {
                it.copy(
                    isShuffle = false,
                    queue = base,
                    currentQueueIndex = idx,
                    prebufferedTrackId = null,
                )
            }
        }
        schedulePersistStandaloneQueue()
        _engineDirectives.tryEmit(EngineDirective.ClearQueuedNext)
        scheduleStandaloneNextPrefetch()
    }

    fun toggleAutoplayRadio() {
        _uiState.update { it.copy(isAutoplayRadio = !it.isAutoplayRadio) }
    }

    // ========================================================================
    // Sleep Timer (Temporizador com Fade-out Suave nos últimos 10 segundos)
    // ========================================================================

    fun setSleepTimerMinutes(minutes: Int) {
        if (minutes <= 0) {
            cancelSleepTimer()
            return
        }
        sleepTimerJob?.cancel()
        restoreVolumeIfFaded()
        val totalSecs = minutes * 60
        _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState(
            isActive = true,
            endOfTrack = false,
            remainingSeconds = totalSecs,
            totalMinutes = minutes,
        )
        sleepTimerJob = scope.launch {
            var remaining = totalSecs
            while (remaining > 0) {
                delay(1000L)
                remaining -= 1
                _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState(
                    isActive = true,
                    endOfTrack = false,
                    remainingSeconds = remaining,
                    totalMinutes = minutes,
                )
                if (remaining in 1..10) {
                    val baseVol = preFadeVolume ?: _uiState.value.volume.also { preFadeVolume = it }
                    val faded = (baseVol * (remaining / 10f)).coerceIn(0.02f, baseVol)
                    _engineDirectives.tryEmit(EngineDirective.SetVolume(faded))
                }
            }
            sendPlaybackCommand("PAUSE")
            _uiState.update { it.copy(isPlaying = false) }
            delay(250L)
            restoreVolumeIfFaded()
            _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState()
        }
    }

    fun setSleepTimerEndOfTrack() {
        sleepTimerJob?.cancel()
        restoreVolumeIfFaded()
        _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState(
            isActive = true,
            endOfTrack = true,
            remainingSeconds = 0,
            totalMinutes = 0,
        )
    }

    fun cancelSleepTimer() {
        sleepTimerJob?.cancel()
        sleepTimerJob = null
        restoreVolumeIfFaded()
        _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState()
    }

    private fun restoreVolumeIfFaded() {
        val base = preFadeVolume ?: return
        preFadeVolume = null
        _engineDirectives.tryEmit(EngineDirective.SetVolume(base))
    }

    fun requestOutputRoute(route: OutputRoute) {
        if (_uiState.value.playbackMode != PlaybackMode.PC_HUB) return
        if (_uiState.value.outputRoute == route) return
        if (route == OutputRoute.LOCAL_PC) {
            lastLoadedStreamTrackId = null
            _engineDirectives.tryEmit(EngineDirective.Stop)
        }
        _uiState.update { it.copy(outputRoute = route) }
        sendJson(
            buildJsonObject {
                put("type", "OUTPUT_ROUTE")
                put("route", route.name)
            }
        )
    }

    fun reportLocalEngineProgress(
        videoId: String,
        positionMs: Long,
        durationMs: Long,
        isPlaying: Boolean,
        isBuffering: Boolean,
    ) {
        _positionMs.value = positionMs
        val snap = _uiState.value
        val nextDuration = if (durationMs > 0) durationMs else snap.durationMs
        if (
            snap.isPlaying != isPlaying ||
            snap.isBuffering != isBuffering ||
            snap.durationMs != nextDuration ||
            (isPlaying && snap.streamErrorMessage != null)
        ) {
            _uiState.update {
                it.copy(
                    isPlaying = isPlaying,
                    isBuffering = isBuffering,
                    durationMs = nextDuration,
                    streamErrorMessage = if (isPlaying) null else it.streamErrorMessage,
                )
            }
        }
        if (snap.playbackMode == PlaybackMode.PC_HUB && snap.outputRoute == OutputRoute.MOBILE_PHONE) {
            sendJson(
                buildJsonObject {
                    put("type", "MOBILE_PROGRESS")
                    put("videoId", videoId)
                    put("positionMs", positionMs)
                    put("durationMs", durationMs)
                    put("isPlaying", isPlaying)
                }
            )
        }
    }

    fun reportLocalTrackEnded(videoId: String) {
        lastLoadedStreamTrackId = null
        val timer = _sleepTimerState.value
        if (timer.isActive && timer.endOfTrack) {
            _sleepTimerState.value = com.tetplayer.mobile.data.SleepTimerState()
            _engineDirectives.tryEmit(EngineDirective.Pause)
            _uiState.update { it.copy(isPlaying = false, isBuffering = false) }
            if (_uiState.value.playbackMode == PlaybackMode.PC_HUB) {
                sendPlaybackCommand("PAUSE")
            }
            return
        }
        if (_uiState.value.playbackMode == PlaybackMode.STANDALONE) {
            advanceStandaloneQueue(isManual = false)
            return
        }
        sendJson(
            buildJsonObject {
                put("type", "MOBILE_TRACK_ENDED")
                put("videoId", videoId)
            }
        )
    }

    fun reportLocalStreamError(videoId: String, message: String) {
        lastLoadedStreamTrackId = null
        _uiState.update {
            it.copy(
                isBuffering = false,
                isPlaying = false,
                streamErrorMessage = message,
            )
        }
        if (_uiState.value.playbackMode == PlaybackMode.PC_HUB) {
            sendJson(
                buildJsonObject {
                    put("type", "MOBILE_STREAM_ERROR")
                    put("videoId", videoId)
                    put("message", message)
                }
            )
        }
    }

    fun retryCurrentStream() {
        val snap = _uiState.value
        val track = snap.currentTrack ?: return
        _uiState.update { it.copy(streamErrorMessage = null, isBuffering = true) }

        if (snap.playbackMode == PlaybackMode.STANDALONE) {
            InnerTubeClient.invalidateStreamCache(track.id)
            loadAndStartStandaloneTrack(track, _positionMs.value, playWhenReady = true)
            return
        }

        if (snap.outputRoute != OutputRoute.MOBILE_PHONE) return
        val encodedToken = URLEncoder.encode(currentToken, "UTF-8")
        val freshUrl = "http://$currentHost:$currentPort/stream/${track.id}?token=$encodedToken&refresh=1"
        lastLoadedStreamTrackId = track.id
        ensurePlaybackServiceStarted()
        _engineDirectives.tryEmit(
            EngineDirective.LoadAndPlay(
                track = track,
                streamUrl = freshUrl,
                startPositionMs = _positionMs.value,
                playWhenReady = true,
                volume = if (snap.isMuted) 0f else snap.volume,
                isStandaloneStream = false,
            )
        )
    }

    fun setThemeOverride(themeId: String?) {
        preferences.setThemeOverride(themeId)
        _uiState.update { it.copy(localThemeOverride = themeId) }
    }

    fun setAuroraEnabled(enabled: Boolean) {
        preferences.setAuroraEnabled(enabled)
        _uiState.update { it.copy(auroraEnabled = enabled) }
    }

    fun setMotionCoverEnabled(enabled: Boolean) {
        preferences.setMotionCoverEnabled(enabled)
        _uiState.update { it.copy(motionCoverEnabled = enabled) }
    }

    fun setBackdropStyle(style: BackdropStyle) {
        preferences.setBackdropStyle(style)
        _uiState.update { it.copy(backdropStyle = style) }
    }

    fun setOledAbyssEnabled(enabled: Boolean) {
        preferences.setOledAbyssEnabled(enabled)
        _uiState.update { it.copy(oledAbyssEnabled = enabled) }
    }

    fun setScrubberStyle(style: ScrubberStyle) {
        preferences.setScrubberStyle(style)
        _uiState.update { it.copy(scrubberStyle = style) }
    }

    fun setCrossfadeSeconds(seconds: Int) {
        val clamped = seconds.coerceIn(0, 12)
        preferences.setCrossfadeSeconds(clamped)
        _uiState.update { it.copy(crossfadeSeconds = clamped) }
        _engineDirectives.tryEmit(EngineDirective.SetCrossfade(clamped))
        if (_uiState.value.playbackMode == PlaybackMode.STANDALONE) {
            scheduleStandaloneNextPrefetch()
        }
    }

    fun setMiniPlayerQuickAction(action: MiniPlayerQuickAction) {
        preferences.setMiniPlayerQuickAction(action)
        _uiState.update { it.copy(miniPlayerQuickAction = action) }
    }

    fun setLockPortraitOrientation(locked: Boolean) {
        preferences.setPortraitLocked(locked)
        _uiState.update { it.copy(lockPortraitOrientation = locked) }
    }

    fun stopPlaybackCompletely() {
        persistQueueJob?.cancel()
        standaloneLoadJob?.cancel()
        standaloneRadioJob?.cancel()
        prebufferJob?.cancel()
        lyricsFetchJob?.cancel()
        cancelSleepTimer()

        val wasPcHub = _uiState.value.playbackMode == PlaybackMode.PC_HUB &&
            _uiState.value.connectionStatus == ConnectionStatus.CONNECTED
        if (wasPcHub) {
            sendPlaybackCommand("PAUSE")
        }

        _engineDirectives.tryEmit(EngineDirective.Stop)
        lastLoadedStreamTrackId = null
        standaloneOriginalQueue = emptyList()
        preferences.clearStandaloneQueueSnapshot()
        _positionMs.value = 0L
        lastLyricsTrackId = null
        _lyricsState.value = MobileLyricsUiState.Idle

        _uiState.update {
            it.copy(
                currentTrack = null,
                queue = emptyList(),
                currentQueueIndex = -1,
                isPlaying = false,
                isBuffering = false,
                durationMs = 0L,
                prebufferedTrackId = null,
                streamErrorMessage = null,
            )
        }
    }

    private fun sendJson(payload: JsonObject) {
        activeWebSocket?.send(json.encodeToString(payload))
    }

    companion object {
        @Volatile
        private var INSTANCE: MobileSessionCoordinator? = null

        fun getInstance(context: Context): MobileSessionCoordinator {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: MobileSessionCoordinator(context.applicationContext).also {
                    INSTANCE = it
                }
            }
        }
    }
}
