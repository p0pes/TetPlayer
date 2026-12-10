package com.tetplayer.mobile.viewmodel

import android.app.Application
import androidx.compose.runtime.Immutable
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tetplayer.mobile.data.BackdropStyle
import com.tetplayer.mobile.data.DiscoveredHub
import com.tetplayer.mobile.data.DownloadedTrackRecord
import com.tetplayer.mobile.data.MiniPlayerQuickAction
import com.tetplayer.mobile.data.MobileAlbum
import com.tetplayer.mobile.data.MobileAlbumDetail
import com.tetplayer.mobile.data.MobileArtistDetail
import com.tetplayer.mobile.data.MobileAuthStatus
import com.tetplayer.mobile.data.MobileLyricsUiState
import com.tetplayer.mobile.data.MobileNavTab
import com.tetplayer.mobile.data.MobilePlaylist
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.OutputRoute
import com.tetplayer.mobile.data.PlayerUiState
import com.tetplayer.mobile.data.SavedHubCredentials
import com.tetplayer.mobile.data.ScrubberStyle
import com.tetplayer.mobile.data.ToastNotification
import com.tetplayer.mobile.network.DeviceDiscovery
import com.tetplayer.mobile.network.InnerTubeClient
import com.tetplayer.mobile.network.MobileSessionCoordinator
import com.tetplayer.mobile.network.PairingUriParser
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
sealed interface SelectedCollectionDetail {
    data class Playlist(val playlist: MobilePlaylist) : SelectedCollectionDetail
    data class Album(val albumId: String, val titleHint: String, val artworkHint: String?) : SelectedCollectionDetail
    data class Artist(val artistId: String?, val artistName: String) : SelectedCollectionDetail
    data object OfflineDownloads : SelectedCollectionDetail
}

@Immutable
data class CatalogUiState(
    val activeTab: MobileNavTab = MobileNavTab.HOME,
    val isNowPlayingExpanded: Boolean = false,
    val showGoogleLoginDialog: Boolean = false,
    val toast: ToastNotification? = null,

    // Home
    val homeTracks: List<MobileTrack> = emptyList(),
    val isLoadingHome: Boolean = false,
    val homeError: String? = null,

    // Search
    val searchQuery: String = "",
    val searchFilter: String = "tracks", // "tracks" | "albums"
    val searchTracks: List<MobileTrack> = emptyList(),
    val searchAlbums: List<MobileAlbum> = emptyList(),
    val isSearching: Boolean = false,
    val searchError: String? = null,
    val hasSearchedOnce: Boolean = false,

    // Library
    val librarySection: String = "playlists", // "playlists" | "albums" | "offline"
    val userPlaylists: List<MobilePlaylist> = emptyList(),
    val userAlbums: List<MobileAlbum> = emptyList(),
    val isLoadingLibrary: Boolean = false,
    val libraryError: String? = null,

    // Detail View
    val selectedDetail: SelectedCollectionDetail? = null,
    val isLoadingDetail: Boolean = false,
    val detailError: String? = null,
    val detailPlaylistTracks: List<MobileTrack> = emptyList(),
    val detailAlbum: MobileAlbumDetail? = null,
    val detailArtist: MobileArtistDetail? = null,
)

class PlayerViewModel(application: Application) : AndroidViewModel(application) {
    private val coordinator = MobileSessionCoordinator.getInstance(application)
    private val discovery = DeviceDiscovery(application)

    val uiState: StateFlow<PlayerUiState> = coordinator.uiState
    val authStatus: StateFlow<MobileAuthStatus> = coordinator.authManager.authStatus
    val likedIds: StateFlow<Set<String>> = coordinator.likedIds
    val downloadedTracks: StateFlow<List<DownloadedTrackRecord>> = coordinator.downloadsManager.downloadedTracks
    val downloadProgress: StateFlow<Map<String, Int>> = coordinator.downloadsManager.activeProgress
    val lyricsState: StateFlow<MobileLyricsUiState> = coordinator.lyricsState
    val positionMs: StateFlow<Long> = coordinator.positionMs
    val sleepTimerState: StateFlow<com.tetplayer.mobile.data.SleepTimerState> = coordinator.sleepTimerState
    val discoveredHubs: StateFlow<List<DiscoveredHub>> = discovery.discoveredHubs
    val isScanning: StateFlow<Boolean> = discovery.isScanning

    private val _recentSearches = MutableStateFlow(coordinator.preferences.getRecentSearches())
    val recentSearches: StateFlow<List<String>> = _recentSearches.asStateFlow()

    private val _catalogState = MutableStateFlow(CatalogUiState())
    val catalogState: StateFlow<CatalogUiState> = _catalogState.asStateFlow()

    private var searchJob: Job? = null
    private var detailJob: Job? = null

    init {
        loadHomeRecommendations(force = false)
        loadLibrary(force = false)
    }

    // ========================================================================
    // Navegação da Shell & Conta Google
    // ========================================================================

    fun selectTab(tab: MobileNavTab) {
        _catalogState.update { it.copy(activeTab = tab, selectedDetail = null) }
        if (tab == MobileNavTab.LIBRARY && _catalogState.value.userPlaylists.isEmpty()) {
            loadLibrary(force = false)
        }
    }

    fun setNowPlayingExpanded(expanded: Boolean) {
        _catalogState.update { it.copy(isNowPlayingExpanded = expanded) }
    }

    fun setShowGoogleLoginDialog(show: Boolean) {
        _catalogState.update { it.copy(showGoogleLoginDialog = show) }
    }

    fun onGoogleCookiesCaptured(rawCookies: String): Boolean {
        val ok = coordinator.completeGoogleLogin(rawCookies)
        if (ok) {
            showToast("Conta Google conectada com sucesso!")
            loadHomeRecommendations(force = true)
            loadLibrary(force = true)
        }
        return ok
    }

    fun logoutGoogle() {
        coordinator.logoutGoogle()
        showToast("Sessão Google desconectada.")
        loadHomeRecommendations(force = true)
        loadLibrary(force = true)
    }

    fun clearToast() {
        _catalogState.update { it.copy(toast = null) }
    }

    fun undoLastAction() {
        val resultMsg = coordinator.undoLastAction()
        if (resultMsg != null) {
            showToast(resultMsg)
        } else {
            clearToast()
        }
    }

    private fun showToast(msg: String, undoLabel: String? = null) {
        _catalogState.update {
            it.copy(
                toast = ToastNotification(
                    id = System.nanoTime(),
                    message = msg,
                    undoLabel = undoLabel,
                )
            )
        }
    }

    // ========================================================================
    // Catálogo Standalone: Home, Busca, Biblioteca e Detalhes
    // ========================================================================

    fun loadHomeRecommendations(force: Boolean = true) {
        val cur = _catalogState.value
        if (cur.isLoadingHome || (!force && cur.homeTracks.isNotEmpty())) return
        _catalogState.update { it.copy(isLoadingHome = true, homeError = null) }
        viewModelScope.launch {
            val res = InnerTubeClient.getHomeRecommendations(coordinator.authManager.getInternalSession())
            res.fold(
                onSuccess = { tracks ->
                    _catalogState.update {
                        it.copy(homeTracks = tracks, isLoadingHome = false, homeError = null)
                    }
                },
                onFailure = {
                    _catalogState.update {
                        it.copy(
                            isLoadingHome = false,
                            homeError = "Sem conexão com o YouTube Music. Você ainda pode ouvir suas músicas baixadas offline.",
                        )
                    }
                }
            )
        }
    }

    fun updateSearchQuery(query: String) {
        _catalogState.update { it.copy(searchQuery = query) }
    }

    fun setSearchFilter(filter: String) {
        _catalogState.update { it.copy(searchFilter = filter) }
        if (_catalogState.value.searchQuery.isNotBlank()) {
            submitSearch()
        }
    }

    fun submitSearch() {
        val q = _catalogState.value.searchQuery.trim()
        if (q.isEmpty()) return
        _recentSearches.value = coordinator.preferences.addRecentSearch(q)
        searchJob?.cancel()
        _catalogState.update {
            it.copy(isSearching = true, searchError = null, hasSearchedOnce = true)
        }
        searchJob = viewModelScope.launch {
            val session = coordinator.authManager.getInternalSession()
            if (_catalogState.value.searchFilter == "albums") {
                InnerTubeClient.searchAlbums(session, q).fold(
                    onSuccess = { albums ->
                        _catalogState.update {
                            it.copy(searchAlbums = albums, isSearching = false, searchError = null)
                        }
                    },
                    onFailure = {
                        _catalogState.update {
                            it.copy(isSearching = false, searchError = "Falha na busca de álbuns. Verifique sua conexão.")
                        }
                    }
                )
            } else {
                InnerTubeClient.searchMusic(session, q).fold(
                    onSuccess = { tracks ->
                        _catalogState.update {
                            it.copy(searchTracks = tracks, isSearching = false, searchError = null)
                        }
                    },
                    onFailure = {
                        _catalogState.update {
                            it.copy(isSearching = false, searchError = "Falha na busca de músicas. Verifique sua conexão.")
                        }
                    }
                )
            }
        }
    }

    fun setLibrarySection(section: String) {
        _catalogState.update { it.copy(librarySection = section) }
    }

    fun searchFromHistory(query: String) {
        _catalogState.update { it.copy(searchQuery = query) }
        submitSearch()
    }

    fun removeRecentSearch(query: String) {
        _recentSearches.value = coordinator.preferences.removeRecentSearch(query)
    }

    fun clearRecentSearches() {
        _recentSearches.value = coordinator.preferences.clearRecentSearches()
    }

    fun setSleepTimerMinutes(minutes: Int) {
        coordinator.setSleepTimerMinutes(minutes)
        showToast("Sleep Timer definido para $minutes min")
    }

    fun setSleepTimerEndOfTrack() {
        coordinator.setSleepTimerEndOfTrack()
        showToast("A música vai pausar ao fim desta faixa")
    }

    fun cancelSleepTimer() {
        coordinator.cancelSleepTimer()
        showToast("Sleep Timer desativado")
    }

    fun loadLibrary(force: Boolean = true) {
        val cur = _catalogState.value
        if (cur.isLoadingLibrary || (!force && cur.userPlaylists.isNotEmpty())) return
        _catalogState.update { it.copy(isLoadingLibrary = true, libraryError = null) }
        viewModelScope.launch {
            val session = coordinator.authManager.getInternalSession()
            val playlistsRes = InnerTubeClient.getUserPlaylists(session)
            val albumsRes = InnerTubeClient.getUserAlbums(session)

            val playlists = playlistsRes.getOrNull()
            val albums = albumsRes.getOrElse { emptyList() }
            if (playlists != null) {
                _catalogState.update {
                    it.copy(
                        userPlaylists = playlists,
                        userAlbums = albums,
                        isLoadingLibrary = false,
                        libraryError = null,
                    )
                }
            } else {
                _catalogState.update {
                    it.copy(
                        isLoadingLibrary = false,
                        libraryError = "Não foi possível sincronizar sua biblioteca agora.",
                    )
                }
            }
        }
    }

    fun createPlaylist(title: String, description: String?) {
        if (title.isBlank()) return
        viewModelScope.launch {
            InnerTubeClient.createPlaylist(
                coordinator.authManager.getInternalSession(),
                title,
                description
            ).fold(
                onSuccess = {
                    showToast("Playlist \"${title.trim()}\" criada!")
                    loadLibrary(force = true)
                },
                onFailure = { err ->
                    showToast(err.message ?: "Erro ao criar playlist.")
                }
            )
        }
    }

    fun addTrackToPlaylist(playlist: MobilePlaylist, track: MobileTrack) {
        viewModelScope.launch {
            InnerTubeClient.addTrackToPlaylist(
                coordinator.authManager.getInternalSession(),
                playlist.id,
                track.id
            ).fold(
                onSuccess = {
                    showToast("Adicionada em \"${playlist.title}\"!")
                },
                onFailure = { err ->
                    showToast(err.message ?: "Erro ao adicionar na playlist.")
                }
            )
        }
    }

    fun openPlaylistDetail(playlist: MobilePlaylist) {
        val target = SelectedCollectionDetail.Playlist(playlist)
        _catalogState.update {
            it.copy(
                selectedDetail = target,
                isLoadingDetail = true,
                detailError = null,
                detailPlaylistTracks = emptyList(),
            )
        }
        detailJob?.cancel()
        detailJob = viewModelScope.launch {
            InnerTubeClient.getPlaylistTracks(
                coordinator.authManager.getInternalSession(),
                playlist.id
            ).fold(
                onSuccess = { tracks ->
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailPlaylistTracks = tracks)
                    }
                },
                onFailure = {
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailError = "Não foi possível abrir esta playlist.")
                    }
                }
            )
        }
    }

    fun openAlbumDetail(albumId: String, titleHint: String, artworkHint: String?) {
        val target = SelectedCollectionDetail.Album(albumId, titleHint, artworkHint)
        _catalogState.update {
            it.copy(
                selectedDetail = target,
                isLoadingDetail = true,
                detailError = null,
                detailAlbum = null,
            )
        }
        detailJob?.cancel()
        detailJob = viewModelScope.launch {
            InnerTubeClient.getAlbumDetails(
                coordinator.authManager.getInternalSession(),
                albumId
            ).fold(
                onSuccess = { detail ->
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailAlbum = detail)
                    }
                },
                onFailure = {
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailError = "Não foi possível carregar este álbum.")
                    }
                }
            )
        }
    }

    fun openArtistDetail(artistId: String?, artistName: String) {
        val target = SelectedCollectionDetail.Artist(artistId, artistName)
        _catalogState.update {
            it.copy(
                selectedDetail = target,
                isLoadingDetail = true,
                detailError = null,
                detailArtist = null,
            )
        }
        detailJob?.cancel()
        detailJob = viewModelScope.launch {
            InnerTubeClient.getArtistDetails(
                coordinator.authManager.getInternalSession(),
                artistId,
                artistName
            ).fold(
                onSuccess = { detail ->
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailArtist = detail)
                    }
                },
                onFailure = {
                    _catalogState.update {
                        it.copy(isLoadingDetail = false, detailError = "Não foi possível carregar o perfil do artista.")
                    }
                }
            )
        }
    }

    fun openOfflineDownloadsDetail() {
        _catalogState.update {
            it.copy(
                selectedDetail = SelectedCollectionDetail.OfflineDownloads,
                isLoadingDetail = false,
                detailError = null,
            )
        }
    }

    fun retryCurrentDetail() {
        when (val d = _catalogState.value.selectedDetail) {
            is SelectedCollectionDetail.Playlist -> openPlaylistDetail(d.playlist)
            is SelectedCollectionDetail.Album -> openAlbumDetail(d.albumId, d.titleHint, d.artworkHint)
            is SelectedCollectionDetail.Artist -> openArtistDetail(d.artistId, d.artistName)
            else -> {}
        }
    }

    fun closeDetail() {
        detailJob?.cancel()
        _catalogState.update { it.copy(selectedDetail = null, detailError = null) }
    }

    // ========================================================================
    // Ações de Reprodução Standalone, Curtidas & Downloads Offline
    // ========================================================================

    fun playTrackList(tracks: List<MobileTrack>, startIndex: Int = 0, shuffleFirst: Boolean = false) {
        if (tracks.isEmpty()) return
        val safeIdx = startIndex.coerceIn(0, tracks.lastIndex)
        val replacedQueue = coordinator.playStandaloneTrackWithQueue(
            track = tracks[safeIdx],
            queue = tracks,
            index = safeIdx,
            shuffleFirst = shuffleFirst,
        )
        if (replacedQueue) {
            showToast("Nova fila iniciada", undoLabel = "Desfazer")
        }
    }

    fun playTrackNext(track: MobileTrack) {
        val canUndo = coordinator.playStandaloneNextInQueue(track)
        showToast(
            msg = "Tocando a seguir: ${track.title}",
            undoLabel = if (canUndo) "Desfazer" else null,
        )
    }

    fun addTrackToQueue(track: MobileTrack) {
        val canUndo = coordinator.addStandaloneTrackToEnd(track)
        showToast(
            msg = "Adicionada ao fim da fila: ${track.title}",
            undoLabel = if (canUndo) "Desfazer" else null,
        )
    }

    fun removeQueueItem(index: Int) {
        val removed = coordinator.removeStandaloneQueueItem(index)
        if (removed != null) {
            showToast(
                msg = "Removida da fila: ${removed.title}",
                undoLabel = "Desfazer",
            )
        }
    }

    fun clearQueue() {
        if (coordinator.clearStandaloneQueue()) {
            showToast(
                msg = "Próximas faixas da fila limpas",
                undoLabel = "Desfazer",
            )
        }
    }

    fun toggleTrackLike(track: MobileTrack) {
        val nowLiked = coordinator.toggleTrackLike(track)
        showToast(
            msg = if (nowLiked) "Adicionada às Curtidas" else "Removida das Curtidas",
            undoLabel = if (!nowLiked) "Desfazer" else null,
        )
    }

    fun downloadTrackOffline(track: MobileTrack) {
        if (coordinator.downloadsManager.isDownloaded(track.id)) {
            coordinator.downloadsManager.deleteDownload(track.id)
            showToast("Download offline removido.")
            return
        }
        showToast("Baixando \"${track.title}\" para ouvir offline...")
        coordinator.downloadsManager.downloadTrackAsync(
            track = track,
            session = coordinator.authManager.getInternalSession(),
        ) { res ->
            res.fold(
                onSuccess = { showToast("Salva offline: ${track.title}") },
                onFailure = { showToast("Falha ao baixar música offline.") }
            )
        }
    }

    fun downloadCollectionOffline(tracks: List<MobileTrack>) {
        if (tracks.isEmpty()) return
        showToast("Baixando ${tracks.size} músicas em segundo plano...")
        coordinator.downloadsManager.downloadCollectionAsync(
            tracks = tracks,
            session = coordinator.authManager.getInternalSession(),
        )
    }

    // ========================================================================
    // Controles do Player & PC Hub Sync
    // ========================================================================

    fun loadSavedCredentials(): SavedHubCredentials? = coordinator.preferences.loadSavedCredentials()

    fun startDiscovery() = discovery.startDiscovery(viewModelScope)

    fun stopDiscovery() = discovery.stopDiscovery()

    fun connectManual(hostName: String, ipAddress: String, port: Int, token: String) {
        discovery.stopDiscovery()
        coordinator.connect(
            hostName = hostName,
            ipAddress = ipAddress,
            port = port,
            token = token,
            saveOnSuccess = true,
        )
    }

    fun connectFromPairingUri(rawUri: String): Boolean {
        val parsed = PairingUriParser.parse(rawUri) ?: return false
        discovery.stopDiscovery()
        _catalogState.update { it.copy(activeTab = MobileNavTab.PC_SYNC) }
        coordinator.connect(
            hostName = parsed.hostName,
            ipAddress = parsed.host,
            port = parsed.port,
            token = parsed.token,
            saveOnSuccess = true,
        )
        return true
    }

    fun disconnect(forgetSaved: Boolean = false) {
        coordinator.disconnect(clearSaved = forgetSaved)
        discovery.startDiscovery(viewModelScope)
    }

    fun togglePlayPause() = coordinator.sendPlaybackCommand("TOGGLE")
    fun stopPlayback() {
        coordinator.stopPlaybackCompletely()
        _catalogState.update { it.copy(isNowPlayingExpanded = false) }
    }
    fun skipNext() = coordinator.sendPlaybackCommand("NEXT")
    fun skipPrevious() = coordinator.sendPlaybackCommand("PREVIOUS")
    fun seekTo(positionMs: Long) = coordinator.sendPlaybackCommand("SEEK", positionMs = positionMs)
    fun setVolume(volume: Float) = coordinator.sendPlaybackCommand("SET_VOLUME", volume = volume)
    fun selectQueueIndex(index: Int) = coordinator.sendPlaybackCommand("SELECT_QUEUE_INDEX", queueIndex = index)
    fun toggleShuffle() = coordinator.sendPlaybackCommand("TOGGLE_SHUFFLE")
    fun cycleRepeat() = coordinator.sendPlaybackCommand("CYCLE_REPEAT")
    fun toggleAutoplayRadio() = coordinator.toggleAutoplayRadio()

    fun setOutputRoute(route: OutputRoute) = coordinator.requestOutputRoute(route)
    fun setThemeOverride(themeId: String?) = coordinator.setThemeOverride(themeId)
    fun setAuroraEnabled(enabled: Boolean) = coordinator.setAuroraEnabled(enabled)
    fun setMotionCoverEnabled(enabled: Boolean) = coordinator.setMotionCoverEnabled(enabled)
    fun setBackdropStyle(style: BackdropStyle) = coordinator.setBackdropStyle(style)
    fun setOledAbyssEnabled(enabled: Boolean) = coordinator.setOledAbyssEnabled(enabled)
    fun setScrubberStyle(style: ScrubberStyle) = coordinator.setScrubberStyle(style)
    fun setCrossfadeSeconds(seconds: Int) = coordinator.setCrossfadeSeconds(seconds)
    fun setMiniPlayerQuickAction(action: MiniPlayerQuickAction) = coordinator.setMiniPlayerQuickAction(action)
    fun setLockPortraitOrientation(locked: Boolean) = coordinator.setLockPortraitOrientation(locked)
    fun loadLyrics(forceRefresh: Boolean = false) = coordinator.loadLyricsForCurrentTrack(forceRefresh)
    fun retryStream() = coordinator.retryCurrentStream()

    override fun onCleared() {
        discovery.stopDiscovery()
        super.onCleared()
    }
}
