import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  AlertTriangle,
  ListMusic,
  Disc3,
  LayoutGrid,
  Grid3x3,
  Search,
  ArrowUpDown,
  ChevronDown,
  Check,
  X,
} from "lucide-react";
import { Playlist, Track, AuthSession, ActiveTab, Album, AlbumDetail, ArtistDetail } from "./types";
import { LocalCacheService } from "./services/cache";
import { PlayerProvider, usePlayer } from "./context/PlayerContext";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { Sidebar } from "./components/Sidebar/Sidebar";
import { PlaylistGridView, LibrarySortOption } from "./components/MainView/PlaylistGridView";
import { PlaylistDetailView } from "./components/MainView/PlaylistDetailView";
import { AlbumGridView } from "./components/MainView/AlbumGridView";
import { AlbumDetailView } from "./components/MainView/AlbumDetailView";
import { ArtistDetailView } from "./components/MainView/ArtistDetailView";
import { GridDensity } from "./components/MainView/AlbumCard";
import { LibraryOverview } from "./components/MainView/LibraryOverview";
import { SearchView } from "./components/MainView/SearchView";
import { StatsView } from "./components/StatsView/StatsView";
import { PlayerBar } from "./components/Player/PlayerBar";
import { NowPlayingDrawer } from "./components/NowPlayingDrawer/NowPlayingDrawer";
import { MiniPlayer } from "./components/MiniPlayer/MiniPlayer";
import { UpdateInfo, checkForAppUpdates } from "./services/updater";
import { UpdateModal } from "./components/UpdateModal/UpdateModal";
import { SettingsModal, SettingsTabId } from "./components/SettingsModal/SettingsModal";
import { CommandPalette } from "./components/CommandPalette/CommandPalette";
import { ShortcutsCheatsheetModal } from "./components/Modals/ShortcutsCheatsheetModal";
import { ShortcutOsd } from "./components/OSD/ShortcutOsd";
import { CreatePlaylistModal } from "./components/Modals/CreatePlaylistModal";
import { AddToPlaylistModal } from "./components/Modals/AddToPlaylistModal";
import { EditPlaylistModal } from "./components/Modals/EditPlaylistModal";
import { ConfirmDeleteModal } from "./components/Modals/ConfirmDeleteModal";
import {
  CollectionContextMenu,
  CollectionContextItem,
} from "./components/ContextMenu/CollectionContextMenu";
import { SettingsService } from "./services/settings";
import { PerformanceTelemetry } from "./services/telemetry";
import { humanizeApiError } from "./utils/errors";
import { extractCleanAuthorFromSubtitle, formatTrackCount } from "./utils/formatters";
import { DownloadsService } from "./services/downloads";
import { NetworkService, useNetworkStatus } from "./services/network";

export default function App() {
  useEffect(() => {
    // Revela a janela apenas quando a interface inicial já estiver montada
    invoke("show_main_window").catch(() => { });

    if (import.meta.env.DEV) {
      PerformanceTelemetry.start();
      return () => PerformanceTelemetry.stop();
    }
  }, []);

  const [playlistHistory, setPlaylistHistory] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem("tetplayer_playlist_history");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);

  const markPlaylistListened = useCallback((playlistId?: string) => {
    if (!playlistId) {
      setActiveCollectionId(null);
      return;
    }
    setActiveCollectionId(playlistId);
    // Salva o histórico de recentes silenciosamente no localStorage sem reordenar a lista ao vivo.
    // A ordem visual só será atualizada quando a tela recarregar ou ao clicar no botão de Sincronizar.
    try {
      const saved = localStorage.getItem("tetplayer_playlist_history");
      const current: Record<string, number> = saved ? JSON.parse(saved) : {};
      const updated = { ...current, [playlistId]: Date.now() };
      localStorage.setItem("tetplayer_playlist_history", JSON.stringify(updated));
    } catch {
      // ignore
    }
  }, []);

  const syncPlaylistHistory = useCallback(() => {
    try {
      const saved = localStorage.getItem("tetplayer_playlist_history");
      if (saved) {
        setPlaylistHistory(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
  }, []);

  return (
    <PlayerProvider onMarkPlaylistListened={markPlaylistListened}>
      <AppContent
        playlistHistory={playlistHistory}
        markPlaylistListened={markPlaylistListened}
        syncPlaylistHistory={syncPlaylistHistory}
        activeCollectionId={activeCollectionId}
      />
    </PlayerProvider>
  );
}

interface AppContentProps {
  playlistHistory: Record<string, number>;
  markPlaylistListened: (playlistId?: string) => void;
  syncPlaylistHistory: () => void;
  activeCollectionId: string | null;
}


export interface NavigationHistoryEntry {
  tab: ActiveTab;
  playlist: Playlist | null;
  album: Album | null;
  artist: { id?: string; name: string } | null;
  searchQuery?: string;
}

function AppContent({
  playlistHistory,
  markPlaylistListened,
  syncPlaylistHistory,
  activeCollectionId,
}: AppContentProps) {
  const {
    currentTrack,
    isNowPlayingOpen,
    isDrawerClosing,
    nowPlayingTab,
    nowPlayingMediaMode,
    showLyrics,
    closeNowPlaying,
    openNowPlaying,
    errorMessage,
    setErrorMessage,
    playTrackWithQueue,
    handleAddTracksToQueue,
    togglePlayPause,
    handleNextTrack,
    isShuffle,
    toggleShuffle,
    isPlaying,
    loadingTrackId,
    mainScrollRef,
    playlistScrollPosRef,
    isMiniPlayer,
    toggleMiniPlayer,
  } = usePlayer();

  // Histórico de Navegação Voltar / Avançar (estado unificado 100% puro e compatível com StrictMode)
  const [historyState, setHistoryState] = useState<{
    stack: NavigationHistoryEntry[];
    index: number;
  }>({
    stack: [{ tab: "library", playlist: null, album: null, artist: null, searchQuery: "" }],
    index: 0,
  });
  const isHistoryNavigatingRef = useRef(false);
  const historyStateRef = useRef(historyState);
  historyStateRef.current = historyState;

  const pushHistoryEntry = useCallback((entry: NavigationHistoryEntry) => {
    if (isHistoryNavigatingRef.current) return;
    setHistoryState((prev) => {
      const current = prev.stack[prev.index];
      if (
        current &&
        current.tab === entry.tab &&
        current.playlist?.id === entry.playlist?.id &&
        current.album?.id === entry.album?.id &&
        current.artist?.name === entry.artist?.name &&
        current.searchQuery === entry.searchQuery
      ) {
        return prev;
      }
      const nextStack = prev.stack.slice(0, prev.index + 1);
      nextStack.push(entry);
      return { stack: nextStack, index: nextStack.length - 1 };
    });
  }, []);



  // Navegação: 'library', 'search' ou 'stats'
  const [activeTab, setActiveTab] = useState<ActiveTab>("library");
  const [librarySection, setLibrarySection] = useState<"all" | "playlists" | "albums">("all");
  const [librarySearchQuery, setLibrarySearchQuery] = useState("");
  const [isLibrarySearchOpen, setIsLibrarySearchOpen] = useState(false);
  const librarySearchInputRef = useRef<HTMLInputElement>(null);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [librarySortBy, setLibrarySortBy] = useState<LibrarySortOption>("recent");
  const [isLibrarySortOpen, setIsLibrarySortOpen] = useState(false);
  const librarySortDropdownRef = useRef<HTMLDivElement>(null);
  const [libraryDensity, setLibraryDensity] = useState<GridDensity>(() => {
    try {
      const saved = localStorage.getItem("tetplayer_library_density");
      return saved === "compact" ? "compact" : "comfortable";
    } catch {
      return "comfortable";
    }
  });

  const handleSetLibraryDensity = useCallback((density: GridDensity) => {
    setLibraryDensity(density);
    try {
      localStorage.setItem("tetplayer_library_density", density);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isLibrarySortOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        librarySortDropdownRef.current &&
        !librarySortDropdownRef.current.contains(e.target as Node)
      ) {
        setIsLibrarySortOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsLibrarySortOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isLibrarySortOpen]);

  // Configurações & Aurora Glow (Aba de Configurações) + Paleta de Comandos (Ctrl+K) + Cheatsheet (?)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [initialSettingsTab, setInitialSettingsTab] = useState<SettingsTabId | undefined>(undefined);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);
  const [auroraIntensity, setAuroraIntensity] = useState<number>(() => {
    return SettingsService.getSetting("auroraGlowIntensity");
  });

  useEffect(() => {
    SettingsService.applySettingsToDOM(SettingsService.getSettings());
    return SettingsService.subscribe((settings, key) => {
      if (!key || key === "auroraGlowIntensity") {
        setAuroraIntensity(settings.auroraGlowIntensity);
      }
    });
  }, []);

  // Eventos globais de modais acionados por useKeyboardShortcuts (suporta atalhos customizáveis — Item 4.6)
  useEffect(() => {
    const onToggleSettings = () => {
      setInitialSettingsTab(undefined);
      setIsSettingsOpen((prev) => !prev);
    };
    const onTogglePalette = () => {
      setIsCommandPaletteOpen((prev) => !prev);
    };
    const onToggleShortcutsHelp = () => {
      setIsShortcutsHelpOpen((prev) => !prev);
    };

    window.addEventListener("tetplayer:toggle-settings", onToggleSettings);
    window.addEventListener("tetplayer:toggle-command-palette", onTogglePalette);
    window.addEventListener("tetplayer:toggle-shortcuts-help", onToggleShortcutsHelp);
    return () => {
      window.removeEventListener("tetplayer:toggle-settings", onToggleSettings);
      window.removeEventListener("tetplayer:toggle-command-palette", onTogglePalette);
      window.removeEventListener("tetplayer:toggle-shortcuts-help", onToggleShortcutsHelp);
    };
  }, []);

  // Auth state
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(false);

function normalizePlaylistItem(pl: Playlist): Playlist {
  if (pl.id === "VLLM" && pl.title.startsWith("🔥")) {
    return { ...pl, title: pl.title.replace(/^🔥\s*/, "") };
  }
  return pl;
}

function normalizePlaylistList(list: Playlist[]): Playlist[] {
  return list.map(normalizePlaylistItem);
}

function syncPlaylistTrackCount(pl: Playlist, count: number): Playlist {
  if (pl.id === "VLLM" || pl.id === "OFFLINE_DOWNLOADS") return pl;
  const label = formatTrackCount(count);
  const author = extractCleanAuthorFromSubtitle(pl.subtitle);
  const nextSubtitle = author ? `${author} • ${label}` : label;
  const nextTrackCount = pl.track_count !== undefined ? label : undefined;

  if (nextSubtitle === pl.subtitle && nextTrackCount === pl.track_count) {
    return pl;
  }
  return {
    ...pl,
    subtitle: nextSubtitle,
    ...(nextTrackCount !== undefined ? { track_count: nextTrackCount } : {}),
  };
}

  // Playlists & Biblioteca (com Cache Local Stale-While-Revalidate)
  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    return normalizePlaylistList(LocalCacheService.getCachedPlaylists() || []);
  });
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const selectedPlaylistRef = useRef<Playlist | null>(null);
  const { isOnline } = useNetworkStatus();


  selectedPlaylistRef.current = selectedPlaylist;
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [isLoadingPlaylistTracks, setIsLoadingPlaylistTracks] = useState(false);
  const [playlistTracksError, setPlaylistTracksError] = useState<string | null>(null);

  // Álbuns & Biblioteca (com Cache Local Stale-While-Revalidate)
  const [albums, setAlbums] = useState<Album[]>(() => {
    return LocalCacheService.getCachedAlbums() || [];
  });
  const [isLoadingAlbums, setIsLoadingAlbums] = useState(false);
  const [downloadVersion, setDownloadVersion] = useState(0);

  useEffect(() => {
    return DownloadsService.subscribe(() => {
      setDownloadVersion((v) => v + 1);
    });
  }, []);

  const displayedPlaylists = useMemo(() => {
    const list = Array.isArray(playlists) ? playlists : [];
    if (isOnline) return list;
    return list.filter((pl) => pl && pl.id && DownloadsService.isCollectionAvailableOffline(pl.id));
  }, [playlists, isOnline, downloadVersion]);

  const displayedAlbums = useMemo(() => {
    const list = Array.isArray(albums) ? albums : [];
    if (isOnline) return list;
    return list.filter((al) => al && al.id && DownloadsService.isCollectionAvailableOffline(al.id));
  }, [albums, isOnline, downloadVersion]);
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const selectedAlbumRef = useRef<Album | null>(null);
  selectedAlbumRef.current = selectedAlbum;
  const [albumDetail, setAlbumDetail] = useState<AlbumDetail | null>(null);
  const [isLoadingAlbumDetail, setIsLoadingAlbumDetail] = useState(false);
  const [albumDetailError, setAlbumDetailError] = useState<string | null>(null);

  // Artista & Perfil Dedicado (com Cache Local Stale-While-Revalidate)
  const [selectedArtist, setSelectedArtist] = useState<{ id?: string; name: string } | null>(null);
  const [artistDetail, setArtistDetail] = useState<ArtistDetail | null>(null);
  const [isLoadingArtistDetail, setIsLoadingArtistDetail] = useState(false);
  const [artistDetailError, setArtistDetailError] = useState<string | null>(null);

  // Controle de posição de rolagem prévia da biblioteca e proteção contra Race Conditions
  const libraryScrollPosRef = useRef<number>(0);
  const activeAlbumRequestIdRef = useRef<string | null>(null);
  const activeArtistRequestIdRef = useRef<string | null>(null);
  const activePlaylistRequestIdRef = useRef<string | null>(null);
  const searchRequestIdRef = useRef(0);
  const openAlbumRequestIdRef = useRef(0);

  // Busca
  const [searchQuery, setSearchQuery] = useState("");
  const searchQueryRef = useRef("");
  searchQueryRef.current = searchQuery;
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchAlbums, setSearchAlbums] = useState<Album[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Coleção Fixada (Playlists + Álbuns unificados na ordem customizada do usuário)
  const [pinnedPlaylistIds, setPinnedPlaylistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("tetplayer_pinned_playlists");
      return saved ? JSON.parse(saved) : ["VLLM"];
    } catch {
      return ["VLLM"];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("tetplayer_pinned_playlists", JSON.stringify(pinnedPlaylistIds));
    } catch {
      // ignore
    }
  }, [pinnedPlaylistIds]);

  // Verificação de Atualizações no GitHub (branch main)
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  // Alerta de aplicativo já em execução (Single Instance)
  const [singleInstanceNotice, setSingleInstanceNotice] = useState<string | null>(null);

  // Modais de Manipulação de Playlist (Sugestão 2.4)
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [createPlaylistInitialTitle, setCreatePlaylistInitialTitle] = useState("");
  const [pendingTracksForNewPlaylist, setPendingTracksForNewPlaylist] = useState<Track[] | null>(null);
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<Track | null>(null);
  const [addToPlaylistBatch, setAddToPlaylistBatch] = useState<{
    tracks: Track[];
    albumTitle?: string;
  } | null>(null);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [deletingPlaylist, setDeletingPlaylist] = useState<Playlist | null>(null);
  const [collectionMenuState, setCollectionMenuState] = useState<{
    item: CollectionContextItem;
    position: { x: number; y: number };
  } | null>(null);
  const [playlistToast, setPlaylistToast] = useState<string | null>(null);

  const showPlaylistToast = useCallback((msg: string) => {
    setPlaylistToast(msg);
    setTimeout(() => {
      setPlaylistToast((current) => (current === msg ? null : current));
    }, 3500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    listen<string>("app-already-running", (event) => {
      setSingleInstanceNotice(
        event.payload || "O TetPlayer já está em execução! Sua janela ativa foi restaurada."
      );
    }).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    if (!singleInstanceNotice) return;
    const timer = setTimeout(() => {
      setSingleInstanceNotice(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [singleInstanceNotice]);

  useEffect(() => {
    // Hidratação a partir do banco de dados SQLite nativo
    LocalCacheService.initDbCache().then(() => {
      const cached = LocalCacheService.getCachedPlaylists();
      if (cached && cached.length > 0) {
        const normalized = normalizePlaylistList(cached);
        setPlaylists((prev) => (prev.length === 0 ? normalized : prev));
      }
      const cachedAlbums = LocalCacheService.getCachedAlbums();
      if (cachedAlbums && cachedAlbums.length > 0) {
        setAlbums((prev) => (prev.length === 0 ? cachedAlbums : prev));
      }
    });

    loadAuthStatus();
    loadPlaylists();
    loadAlbums();

    // Checa atualizações na branch main do GitHub após inicialização
    let isMounted = true;
    const timer = setTimeout(async () => {
      try {
        const alreadyChecked = sessionStorage.getItem("tetplayer_update_checked");
        if (alreadyChecked) return;
        sessionStorage.setItem("tetplayer_update_checked", "true");

        const info = await checkForAppUpdates();
        if (isMounted && info.hasUpdate) {
          setUpdateInfo(info);
        }
      } catch (err) {
        console.warn("[App] Erro na verificação de atualização:", err);
      }
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, []);

  async function loadAuthStatus() {
    setIsCheckingAuth(true);
    try {
      const res = await invoke<AuthSession>("get_auth_status");
      setAuth(res);
    } catch (err) {
      console.error("Erro ao verificar auth:", err);
    } finally {
      setIsCheckingAuth(false);
    }
  }

  // Carregamento de Playlists com Stale-While-Revalidate (0ms de espera)
  const loadPlaylists = useCallback(async () => {
    syncPlaylistHistory();
    setIsLoadingPlaylists(true);
    setPlaylistsError(null);
    try {
      const rawRes = await invoke<Playlist[]>("get_user_playlists");
      const res = Array.isArray(rawRes) ? normalizePlaylistList(rawRes) : rawRes;
      if (res && res.length > 1) {
        setPlaylists(res);
        LocalCacheService.saveCachedPlaylists(res);
      } else if (res && res.length === 1 && res[0].id === "VLLM") {
        // Se a rede retornou apenas a playlist padrão de Curtidas, preserva playlists em cache se existirem
        setPlaylists((prev) => (prev.length > 1 ? prev : res));
      } else if (res && res.length > 0) {
        setPlaylists(res);
        LocalCacheService.saveCachedPlaylists(res);
      }
    } catch (err) {
      console.warn("Falha ao carregar playlists da rede, mantendo cache local:", err);
      setPlaylistsError(humanizeApiError(err, "Não foi possível carregar suas playlists."));
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, [syncPlaylistHistory]);

  // Carregamento de Álbuns com Stale-While-Revalidate (0ms de espera)
  const loadAlbums = useCallback(async () => {
    syncPlaylistHistory();
    setIsLoadingAlbums(true);
    try {
      const res = await invoke<Album[]>("get_user_albums");
      if (res && res.length > 0) {
        setAlbums(res);
        LocalCacheService.saveCachedAlbums(res);
      }
    } catch (err) {
      console.warn("Falha ao carregar álbuns da rede, mantendo cache local:", err);
    } finally {
      setIsLoadingAlbums(false);
    }
  }, [syncPlaylistHistory]);

  const handleRefreshAuth = useCallback(async () => {
    setIsCheckingAuth(true);
    try {
      const res = await invoke<AuthSession>("refresh_auth");
      setAuth(res);
      await Promise.all([loadPlaylists(), loadAlbums()]);
    } catch (err) {
      setErrorMessage(`Erro ao atualizar sessão: ${String(err)}`);
    } finally {
      setIsCheckingAuth(false);
    }
  }, [loadPlaylists, loadAlbums, setErrorMessage]);

  const handleGoogleLogin = useCallback(async () => {
    try {
      await invoke("start_google_login");
    } catch (err) {
      setErrorMessage(`Erro ao iniciar login do Google: ${String(err)}`);
    }
  }, [setErrorMessage]);

  const handleGoogleLogout = useCallback(async () => {
    try {
      await invoke("logout_google");
      setAuth(null);
      await Promise.all([loadPlaylists(), loadAlbums()]);
    } catch (err) {
      setErrorMessage(`Erro ao desconectar conta: ${String(err)}`);
    }
  }, [loadPlaylists, loadAlbums, setErrorMessage]);

  // Selecionar Playlist com Stale-While-Revalidate e tolerância offline
  const handleSelectPlaylist = useCallback(async (playlist: Playlist, optimisticTracks?: Track[]) => {
    if (!selectedPlaylistRef.current && !selectedAlbumRef.current && !selectedArtist) {
      libraryScrollPosRef.current = mainScrollRef.current?.scrollTop || 0;
    }
    activePlaylistRequestIdRef.current = playlist.id;
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled(false);
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    pushHistoryEntry({
      tab: "library",
      playlist,
      album: null,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    setSelectedPlaylist(playlist);
    setSelectedAlbum(null);
    setAlbumDetail(null);
    setSelectedArtist(null);
    setArtistDetail(null);
    setActiveTab("library");
    closeNowPlaying();

    // Exibe faixas em cache instantaneamente (0ms) se existirem
    const cachedTracks = optimisticTracks || LocalCacheService.getCachedPlaylistTracks(playlist.id);
    if (cachedTracks && cachedTracks.length > 0) {
      setPlaylistTracks(cachedTracks);
    } else {
      setPlaylistTracks([]);
    }

    if (!NetworkService.isOnline()) {
      setIsLoadingPlaylistTracks(false);
      if (!cachedTracks || cachedTracks.length === 0) {
        setErrorMessage("Playlist indisponível offline: nenhuma faixa foi baixada ou armazenada em cache.");
      }
      return;
    }

    setIsLoadingPlaylistTracks(true);
    setPlaylistTracksError(null);
    setErrorMessage(null);

    try {
      const tracks = await invoke<Track[]>("get_playlist_tracks", {
        playlistId: playlist.id,
      });
      if (activePlaylistRequestIdRef.current === playlist.id) {
        // Se foi recém-criada com faixas otimistas e o YTM ainda não indexou todas, preserva as otimistas
        const finalTracks =
          optimisticTracks && optimisticTracks.length > (tracks?.length || 0)
            ? optimisticTracks
            : tracks;
        setPlaylistTracks(finalTracks);
        LocalCacheService.saveCachedPlaylistTracks(playlist.id, finalTracks);

        // Sincroniza a contagem real de faixas reproduzíveis na Sidebar e na Biblioteca
        // (evita divergência como "114 itens" na Sidebar vs "113 músicas" quando há vídeos removidos)
        if (playlist.id !== "VLLM" && playlist.id !== "OFFLINE_DOWNLOADS") {
          const actualCount = finalTracks.length;
          setPlaylists((prev) => {
            let changed = false;
            const updated = prev.map((p) => {
              if (p.id !== playlist.id) return p;
              const synced = syncPlaylistTrackCount(p, actualCount);
              if (synced !== p) changed = true;
              return synced;
            });
            if (changed) {
              LocalCacheService.saveCachedPlaylists(updated);
              return updated;
            }
            return prev;
          });
          setSelectedPlaylist((prev) =>
            prev && prev.id === playlist.id
              ? syncPlaylistTrackCount(prev, actualCount)
              : prev
          );
        }
      }
    } catch (err) {
      if (activePlaylistRequestIdRef.current === playlist.id) {
        if (cachedTracks && cachedTracks.length > 0) {
          console.warn("Falha ao revalidar playlist pela rede, mantendo cache local offline:", err);
        } else {
          const msg = humanizeApiError(err, "Erro ao carregar músicas da playlist.");
          setPlaylistTracksError(msg);
          setErrorMessage(msg);
        }
      }
    } finally {
      if (activePlaylistRequestIdRef.current === playlist.id) {
        setIsLoadingPlaylistTracks(false);
      }
    }
  }, [mainScrollRef, playlistScrollPosRef, setErrorMessage, closeNowPlaying, selectedArtist, pushHistoryEntry]);

  // Selecionar Álbum com Stale-While-Revalidate (0ms instant display)
  const handleSelectAlbum = useCallback(async (album: Album) => {
    if (!selectedPlaylistRef.current && !selectedAlbumRef.current && !selectedArtist) {
      libraryScrollPosRef.current = mainScrollRef.current?.scrollTop || 0;
    }
    activeAlbumRequestIdRef.current = album.id;
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled(false);
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
    pushHistoryEntry({
      tab: "library",
      playlist: null,
      album,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    setSelectedAlbum(album);
    setSelectedPlaylist(null);
    setSelectedArtist(null);
    setArtistDetail(null);
    setActiveTab("library");
    closeNowPlaying();

    let cachedDetail = LocalCacheService.getCachedAlbumDetail(album.id);
    if (!cachedDetail) {
      const offlineTracks = LocalCacheService.getCachedPlaylistTracks(album.id);
      if (offlineTracks && offlineTracks.length > 0) {
        cachedDetail = {
          id: album.id,
          title: album.title,
          artist: album.artist,
          year: album.year || "",
          artwork_url: album.artwork_url || "",
          track_count: offlineTracks.length,
          tracks: offlineTracks,
          related_albums: [],
        };
      }
    }
    if (cachedDetail) {
      setAlbumDetail(cachedDetail);
    } else {
      setAlbumDetail(null);
    }

    if (!NetworkService.isOnline()) {
      setIsLoadingAlbumDetail(false);
      if (!cachedDetail) {
        setErrorMessage("Álbum indisponível offline: não foi baixado nem armazenado em cache.");
      }
      return;
    }

    setIsLoadingAlbumDetail(true);
    setAlbumDetailError(null);
    setErrorMessage(null);

    try {
      const detail = await invoke<AlbumDetail>("get_album_details", {
        browseId: album.id,
      });
      if (activeAlbumRequestIdRef.current !== album.id) return;
      const enrichedDetail: AlbumDetail = {
        ...detail,
        artwork_url: detail.artwork_url || album.artwork_url,
        title:
          detail.title && detail.title !== "Álbum"
            ? detail.title
            : album.title && album.title !== "Álbum"
              ? album.title
              : detail.title,
        artist:
          detail.artist && detail.artist !== "Artista"
            ? detail.artist
            : album.artist && album.artist !== "Artista"
              ? album.artist
              : detail.artist,
      };
      setAlbumDetail(enrichedDetail);
      LocalCacheService.saveCachedAlbumDetail(album.id, enrichedDetail);
    } catch (err) {
      if (activeAlbumRequestIdRef.current === album.id) {
        if (cachedDetail) {
          console.warn("Falha ao revalidar álbum pela rede, mantendo cache local offline:", err);
        } else {
          const msg = humanizeApiError(err, "Erro ao carregar detalhes do álbum.");
          setAlbumDetailError(msg);
          setErrorMessage(msg);
        }
      }
    } finally {
      if (activeAlbumRequestIdRef.current === album.id) {
        setIsLoadingAlbumDetail(false);
      }
    }
  }, [mainScrollRef, playlistScrollPosRef, setErrorMessage, closeNowPlaying, selectedArtist, pushHistoryEntry]);

  // Selecionar Artista com Stale-While-Revalidate (0ms instant display)
  const handleSelectArtist = useCallback(
    async (artist: { id?: string; name: string }) => {
      if (!artist.name || artist.name === "Artista") return;
      if (!selectedPlaylistRef.current && !selectedAlbumRef.current && !selectedArtist) {
        libraryScrollPosRef.current = mainScrollRef.current?.scrollTop || 0;
      }
      const cacheKey = artist.id || artist.name.trim().toLowerCase();
      activeArtistRequestIdRef.current = cacheKey;
      playlistScrollPosRef.current = 0;
      setIsHeaderScrolled(false);
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
      pushHistoryEntry({
        tab: "library",
        playlist: null,
        album: null,
        artist,
        searchQuery: searchQueryRef.current,
      });
      setSelectedArtist(artist);
      setSelectedPlaylist(null);
      setSelectedAlbum(null);
      setAlbumDetail(null);
      setActiveTab("library");
      closeNowPlaying();

      const cached = LocalCacheService.getCachedArtistDetail(cacheKey);
      if (cached) {
        setArtistDetail(cached);
      } else {
        setArtistDetail(null);
      }

      if (!NetworkService.isOnline()) {
        if (cached) {
          setIsLoadingArtistDetail(false);
          return;
        }
        try {
          const downloaded = await DownloadsService.getDownloadedTracks();
          if (activeArtistRequestIdRef.current !== cacheKey) return;
          const artistLower = artist.name.trim().toLowerCase();
          const matchedTracks: Track[] = downloaded
            .filter((d) => d.artist?.toLowerCase().includes(artistLower))
            .map((d) => ({
              id: d.video_id,
              title: d.title,
              artist: d.artist,
              duration_seconds: d.duration_seconds,
              duration: d.duration_seconds
                ? `${Math.floor(d.duration_seconds / 60)}:${String(d.duration_seconds % 60).padStart(2, "0")}`
                : undefined,
              artwork_url: d.artwork_url,
            }));

          if (matchedTracks.length > 0) {
            setArtistDetail({
              id: artist.id || cacheKey,
              name: artist.name,
              artwork_url: matchedTracks[0].artwork_url,
              tracks: matchedTracks,
              albums: [],
            });
          } else {
            setErrorMessage(
              "Artista indisponível offline: nenhuma informação ou música deste artista foi salva no dispositivo."
            );
          }
        } catch {
          if (activeArtistRequestIdRef.current !== cacheKey) return;
          setErrorMessage(
            "Artista indisponível offline: nenhuma informação ou música deste artista foi salva no dispositivo."
          );
        } finally {
          if (activeArtistRequestIdRef.current === cacheKey) {
            setIsLoadingArtistDetail(false);
          }
        }
        return;
      }

      setIsLoadingArtistDetail(true);
      setArtistDetailError(null);
      setErrorMessage(null);

      try {
        const detail = await invoke<ArtistDetail>("get_artist_details", {
          artistId: artist.id || null,
          artistName: artist.name,
        });
        if (activeArtistRequestIdRef.current !== cacheKey) return;
        setArtistDetail(detail);
        LocalCacheService.saveCachedArtistDetail(cacheKey, detail);
        if (detail.id) {
          LocalCacheService.saveCachedArtistDetail(detail.id, detail);
        }
      } catch (err) {
        if (activeArtistRequestIdRef.current === cacheKey) {
          if (cached) {
            console.warn("Falha ao revalidar artista pela rede, mantendo cache local offline:", err);
          } else {
            const msg = humanizeApiError(err, "Erro ao carregar informações do artista.");
            setArtistDetailError(msg);
            setErrorMessage(msg);
          }
        }
      } finally {
        if (activeArtistRequestIdRef.current === cacheKey) {
          setIsLoadingArtistDetail(false);
        }
      }
    },
    [mainScrollRef, playlistScrollPosRef, setErrorMessage, closeNowPlaying, selectedArtist, pushHistoryEntry]
  );

  // Escuta evento de abertura de perfil do artista
  useEffect(() => {
    function handleSearchArtistEvent(e: Event) {
      const customEvent = e as CustomEvent<{ query: string; artistId?: string }>;
      const artist = customEvent.detail?.query;
      const artistId = customEvent.detail?.artistId;
      if (artist) {
        handleSelectArtist({ id: artistId, name: artist });
      }
    }

    window.addEventListener("tetplayer:search-artist", handleSearchArtistEvent);
    return () => window.removeEventListener("tetplayer:search-artist", handleSearchArtistEvent);
  }, [handleSelectArtist]);

  // Escuta evento de abertura de álbum (via Menu de Contexto ou Drawer)
  useEffect(() => {
    async function handleOpenAlbumEvent(e: Event) {
      const customEvent = e as CustomEvent<{
        albumId?: string;
        albumTitle?: string;
        artist?: string;
        artworkUrl?: string;
      }>;
      const { albumId, albumTitle, artist, artworkUrl } = customEvent.detail || {};

      if (albumId) {
        openAlbumRequestIdRef.current++;
        const existing = albums.find((a) => a.id === albumId);
        const targetAlbum: Album = existing
          ? { ...existing, artwork_url: existing.artwork_url || artworkUrl }
          : {
            id: albumId,
            title: albumTitle || "Álbum",
            artist: artist || "Artista",
            year: "",
            artwork_url: artworkUrl || "",
            album_type: "album",
          };
        handleSelectAlbum(targetAlbum);
      } else if (albumTitle) {
        const reqId = ++openAlbumRequestIdRef.current;
        let searchReqId: number | null = null;
        try {
          const query = [albumTitle, artist].filter(Boolean).join(" ");
          const found = await invoke<Album | null>("search_album_by_name", { query });
          if (openAlbumRequestIdRef.current !== reqId) return;
          if (found) {
            handleSelectAlbum(found);
          } else {
            closeNowPlaying();
            setSearchQuery(albumTitle);
            setActiveTab("search");
            searchReqId = ++searchRequestIdRef.current;
            setIsSearching(true);
            setHasSearched(true);
            const [res, albRes] = await Promise.all([
              invoke<Track[]>("search_tracks", { query: albumTitle }),
              invoke<Album[]>("search_albums", { query: albumTitle }).catch(() => [] as Album[]),
            ]);
            if (searchRequestIdRef.current !== searchReqId) return;
            setSearchResults(res);
            setSearchAlbums(albRes);
          }
        } catch (err) {
          if (openAlbumRequestIdRef.current === reqId) {
            setErrorMessage(`Álbum não encontrado: ${String(err)}`);
          }
        } finally {
          if (searchReqId !== null && searchRequestIdRef.current === searchReqId) {
            setIsSearching(false);
          }
        }
      }
    }

    window.addEventListener("tetplayer:open-album", handleOpenAlbumEvent);
    return () => window.removeEventListener("tetplayer:open-album", handleOpenAlbumEvent);
  }, [albums, handleSelectAlbum, setErrorMessage, closeNowPlaying]);

  // Escuta evento de mudança na autenticação (quando o login via Webview do Google conclui)
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    listen<AuthSession>("auth-changed", (event) => {
      if (event.payload) {
        setAuth(event.payload);
        loadPlaylists();
        loadAlbums();
        if (selectedPlaylistRef.current) {
          handleSelectPlaylist(selectedPlaylistRef.current);
        }
        if (selectedAlbumRef.current) {
          handleSelectAlbum(selectedAlbumRef.current);
        }
      }
    }).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [loadPlaylists, loadAlbums, handleSelectPlaylist, handleSelectAlbum]);

  // Manipulação de Playlists: Criar, Adicionar, Remover, Editar, Excluir (Sugestão 2.4)
  const handleCreatePlaylist = useCallback(
    async (title: string, description?: string, privacy?: string) => {
      try {
        const newPlaylist = await invoke<Playlist>("create_playlist", {
          title,
          description: description || null,
          privacyStatus: privacy || "PRIVATE",
        });

        setPlaylists((prev) => {
          const updated = [newPlaylist, ...prev.filter((p) => p.id !== newPlaylist.id)];
          LocalCacheService.saveCachedPlaylists(updated);
          return updated;
        });

        if (pendingTracksForNewPlaylist && pendingTracksForNewPlaylist.length > 0) {
          const tracksToAdd = [...pendingTracksForNewPlaylist];
          setPendingTracksForNewPlaylist(null);
          setCreatePlaylistInitialTitle("");
          LocalCacheService.saveCachedPlaylistTracks(newPlaylist.id, tracksToAdd);
          showPlaylistToast(`Adicionando ${tracksToAdd.length} faixas à nova playlist...`);

          const batchSize = 3;
          for (let i = 0; i < tracksToAdd.length; i += batchSize) {
            const batch = tracksToAdd.slice(i, i + batchSize);
            await Promise.all(
              batch.map((t) =>
                invoke("add_track_to_playlist", {
                  playlistId: newPlaylist.id,
                  videoId: t.id,
                }).catch((addErr) => {
                  console.error("Erro ao adicionar faixa na playlist recém-criada:", addErr);
                })
              )
            );
          }

          LocalCacheService.saveCachedPlaylistTracks(newPlaylist.id, tracksToAdd);
          showPlaylistToast(`Playlist "${title}" criada com ${tracksToAdd.length} faixas do álbum!`);
          handleSelectPlaylist(newPlaylist, tracksToAdd);
        } else {
          showPlaylistToast(`Playlist "${title}" criada com sucesso no YouTube Music!`);
          handleSelectPlaylist(newPlaylist);
        }
      } catch (err) {
        setErrorMessage(`Erro ao criar playlist: ${String(err)}`);
        throw err;
      }
    },
    [handleSelectPlaylist, showPlaylistToast, setErrorMessage, pendingTracksForNewPlaylist]
  );

  const handleAddTrackToPlaylist = useCallback(
    async (playlist: Playlist, track: Track) => {
      try {
        await invoke("add_track_to_playlist", {
          playlistId: playlist.id,
          videoId: track.id,
        });

        if (selectedPlaylistRef.current?.id === playlist.id) {
          setPlaylistTracks((prev) => {
            const updated = [...prev, track];
            LocalCacheService.saveCachedPlaylistTracks(playlist.id, updated);
            setPlaylists((prevPlaylists) => {
              const nextPlaylists = prevPlaylists.map((p) =>
                p.id === playlist.id ? syncPlaylistTrackCount(p, updated.length) : p
              );
              LocalCacheService.saveCachedPlaylists(nextPlaylists);
              return nextPlaylists;
            });
            return updated;
          });
        } else {
          // Mantém o cache local da playlist atualizado mesmo quando adicionada a partir da Busca (Item 5.5)
          const cached = LocalCacheService.getCachedPlaylistTracks(playlist.id);
          if (cached) {
            const updated = [...cached, track];
            LocalCacheService.saveCachedPlaylistTracks(playlist.id, updated);
            setPlaylists((prevPlaylists) => {
              const nextPlaylists = prevPlaylists.map((p) =>
                p.id === playlist.id ? syncPlaylistTrackCount(p, updated.length) : p
              );
              LocalCacheService.saveCachedPlaylists(nextPlaylists);
              return nextPlaylists;
            });
          }
        }

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("tetplayer:library-tracks-changed"));
        }

        showPlaylistToast(`"${track.title}" adicionada a "${playlist.title}"!`);
      } catch (err) {
        setErrorMessage(`Erro ao adicionar à playlist: ${String(err)}`);
        throw err;
      }
    },
    [showPlaylistToast, setErrorMessage]
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    async (track: Track, playlistId: string) => {
      const isCurrentlySelected = selectedPlaylistRef.current?.id === playlistId;
      const previousTracks = isCurrentlySelected
        ? [...playlistTracks]
        : LocalCacheService.getCachedPlaylistTracks(playlistId) || [];
      const updatedTracks = previousTracks.filter((t) =>
        t.set_video_id && track.set_video_id
          ? t.set_video_id !== track.set_video_id
          : t.id !== track.id
      );

      // 0ms Optimistic UI removal (apenas se esta playlist ainda estiver selecionada)
      if (isCurrentlySelected) {
        setPlaylistTracks(updatedTracks);
      }

      try {
        await invoke("remove_track_from_playlist", {
          playlistId,
          videoId: track.id,
          setVideoId: track.set_video_id || null,
        });

        LocalCacheService.saveCachedPlaylistTracks(playlistId, updatedTracks);
        setPlaylists((prevPlaylists) => {
          const nextPlaylists = prevPlaylists.map((p) =>
            p.id === playlistId ? syncPlaylistTrackCount(p, updatedTracks.length) : p
          );
          LocalCacheService.saveCachedPlaylists(nextPlaylists);
          return nextPlaylists;
        });
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("tetplayer:library-tracks-changed"));
        }
        showPlaylistToast(`"${track.title}" removida da playlist.`);
      } catch (err) {
        // Rollback seguro sem corromper outra playlist aberta durante o await
        if (selectedPlaylistRef.current?.id === playlistId) {
          setPlaylistTracks(previousTracks);
        }
        setErrorMessage(`Erro ao remover música da playlist: ${String(err)}`);
      }
    },
    [playlistTracks, showPlaylistToast, setErrorMessage]
  );

  const handleReorderPlaylistTrack = useCallback(
    async (fromIndex: number, toIndex: number) => {
      const playlist = selectedPlaylistRef.current;
      if (
        !playlist ||
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= playlistTracks.length ||
        toIndex >= playlistTracks.length
      ) {
        return;
      }

      const playlistId = playlist.id;
      const previousTracks = [...playlistTracks];
      const reordered = [...previousTracks];
      const [movedTrack] = reordered.splice(fromIndex, 1);
      if (!movedTrack) return;
      reordered.splice(toIndex, 0, movedTrack);

      // 0ms Optimistic UI update (sem flicker ou espera de rede)
      setPlaylistTracks(reordered);
      LocalCacheService.saveCachedPlaylistTracks(playlistId, reordered);

      try {
        let workingMoved = movedTrack;
        let workingReordered = reordered;

        // Se o cache local for antigo e não tiver set_video_id, sincroniza uma vez antes de enviar a reordenação
        if (!workingMoved.set_video_id) {
          const fresh = await invoke<Track[]>("get_playlist_tracks", { playlistId });
          if (fresh && fresh.length === previousTracks.length) {
            const enrichedPrev = previousTracks.map((t, idx) => ({
              ...t,
              set_video_id: fresh[idx]?.id === t.id ? fresh[idx]?.set_video_id : t.set_video_id,
            }));
            const enrichedReordered = [...enrichedPrev];
            const [enrichedMoved] = enrichedReordered.splice(fromIndex, 1);
            enrichedReordered.splice(toIndex, 0, enrichedMoved);
            workingMoved = enrichedMoved;
            workingReordered = enrichedReordered;
            if (selectedPlaylistRef.current?.id === playlistId) {
              setPlaylistTracks(enrichedReordered);
            }
            LocalCacheService.saveCachedPlaylistTracks(playlistId, enrichedReordered);
          }
        }

        const setVideoId = workingMoved.set_video_id;
        if (!setVideoId) {
          throw new Error("Identificador da faixa na playlist (setVideoId) indisponível para sincronizar.");
        }

        const successorSetVideoId =
          toIndex < workingReordered.length - 1
            ? workingReordered[toIndex + 1]?.set_video_id || null
            : null;
        const predecessorSetVideoId =
          toIndex === workingReordered.length - 1
            ? workingReordered[toIndex - 1]?.set_video_id || null
            : null;
        const wasAdjacentToEnd = fromIndex === workingReordered.length - 2;

        await invoke("reorder_playlist_track", {
          playlistId,
          setVideoId,
          successorSetVideoId,
          predecessorSetVideoId,
          wasAdjacentToEnd,
        });
      } catch (err) {
        if (selectedPlaylistRef.current?.id === playlistId) {
          setPlaylistTracks(previousTracks);
        }
        LocalCacheService.saveCachedPlaylistTracks(playlistId, previousTracks);
        setErrorMessage(`Erro ao reordenar música na playlist: ${String(err)}`);
      }
    },
    [playlistTracks, setErrorMessage]
  );

  const handleEditPlaylistMetadata = useCallback(
    async (playlistId: string, title: string, description?: string) => {
      try {
        await invoke("edit_playlist_metadata", {
          playlistId,
          title,
          description: description !== undefined ? description : null,
        });

        setPlaylists((prev) => {
          const updated = prev.map((p) =>
            p.id === playlistId ? { ...p, title, description } : p
          );
          LocalCacheService.saveCachedPlaylists(updated);
          return updated;
        });

        if (selectedPlaylistRef.current?.id === playlistId) {
          setSelectedPlaylist((prev) => (prev ? { ...prev, title, description } : null));
        }

        showPlaylistToast(`Playlist atualizada para "${title}"!`);
      } catch (err) {
        setErrorMessage(`Erro ao editar playlist: ${String(err)}`);
        throw err;
      }
    },
    [showPlaylistToast, setErrorMessage]
  );

  const handleConfirmDeletePlaylist = useCallback(async () => {
    if (!deletingPlaylist) return;
    const target = deletingPlaylist;

    try {
      await invoke("delete_playlist", { playlistId: target.id });

      setPlaylists((prev) => {
        const updated = prev.filter((p) => p.id !== target.id);
        LocalCacheService.saveCachedPlaylists(updated);
        return updated;
      });

      setPinnedPlaylistIds((prev) => {
        const updated = prev.filter((id) => id !== target.id);
        try {
          localStorage.setItem("tetplayer_pinned_playlists", JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      if (selectedPlaylistRef.current?.id === target.id) {
        setSelectedPlaylist(null);
      }

      showPlaylistToast(`Playlist "${target.title}" removida da sua biblioteca com sucesso.`);
    } catch (err) {
      setErrorMessage(`Erro ao excluir playlist: ${String(err)}`);
      throw err;
    }
  }, [deletingPlaylist, showPlaylistToast, setErrorMessage]);

  // Escuta eventos globais de adicionar/remover de playlists
  useEffect(() => {
    const handleOpenAddToPlaylist = (e: Event) => {
      const customEvent = e as CustomEvent<{ track: Track }>;
      if (customEvent.detail?.track) {
        setAddToPlaylistTrack(customEvent.detail.track);
      }
    };

    const handleRemoveFromPlaylist = (e: Event) => {
      const customEvent = e as CustomEvent<{ track: Track; playlistId: string }>;
      if (customEvent.detail?.track && customEvent.detail?.playlistId) {
        handleRemoveTrackFromPlaylist(customEvent.detail.track, customEvent.detail.playlistId);
      }
    };

    const handleOpenAddTracksToPlaylist = (e: Event) => {
      const customEvent = e as CustomEvent<{ tracks: Track[]; albumTitle?: string }>;
      if (customEvent.detail?.tracks && customEvent.detail.tracks.length > 0) {
        setAddToPlaylistBatch({
          tracks: customEvent.detail.tracks,
          albumTitle: customEvent.detail.albumTitle,
        });
      }
    };

    const handleCollectionContextMenu = (e: Event) => {
      const customEvent = e as CustomEvent<{
        x: number;
        y: number;
        item: CollectionContextItem;
      }>;
      if (customEvent.detail?.item) {
        setCollectionMenuState({
          position: { x: customEvent.detail.x, y: customEvent.detail.y },
          item: customEvent.detail.item,
        });
      }
    };

    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ message: string }>;
      if (customEvent.detail?.message) {
        showPlaylistToast(customEvent.detail.message);
      }
    };

    const handleSaveQueueAsPlaylist = (e: Event) => {
      const customEvent = e as CustomEvent<{ tracks: Track[] }>;
      const tracks = customEvent.detail?.tracks;
      if (tracks && tracks.length > 0) {
        setPendingTracksForNewPlaylist(tracks);
        setCreatePlaylistInitialTitle("Fila do TetPlayer");
        setIsCreatePlaylistOpen(true);
      }
    };

    window.addEventListener("tetplayer:open-add-to-playlist", handleOpenAddToPlaylist);
    window.addEventListener("tetplayer:open-add-tracks-to-playlist", handleOpenAddTracksToPlaylist);
    window.addEventListener("tetplayer:remove-from-playlist", handleRemoveFromPlaylist);
    window.addEventListener("tetplayer:collection-context-menu", handleCollectionContextMenu);
    window.addEventListener("tetplayer:toast", handleToastEvent);
    window.addEventListener("tetplayer:save-queue-as-playlist", handleSaveQueueAsPlaylist);

    return () => {
      window.removeEventListener("tetplayer:open-add-to-playlist", handleOpenAddToPlaylist);
      window.removeEventListener("tetplayer:open-add-tracks-to-playlist", handleOpenAddTracksToPlaylist);
      window.removeEventListener("tetplayer:remove-from-playlist", handleRemoveFromPlaylist);
      window.removeEventListener("tetplayer:collection-context-menu", handleCollectionContextMenu);
      window.removeEventListener("tetplayer:toast", handleToastEvent);
      window.removeEventListener("tetplayer:save-queue-as-playlist", handleSaveQueueAsPlaylist);
    };
  }, [handleRemoveTrackFromPlaylist, showPlaylistToast]);

  const handleRemoveDuplicateTracks = useCallback(
    async (duplicates: Track[]) => {
      const targetPlaylist = selectedPlaylistRef.current;
      if (!targetPlaylist || duplicates.length === 0) return;

      const playlistId = targetPlaylist.id;
      const removable = duplicates.filter((t) => Boolean(t.set_video_id));
      if (removable.length === 0) return;

      const removedSetIds = new Set<string>();
      for (const dup of removable) {
        if (!dup.set_video_id) continue;
        try {
          await invoke("remove_track_from_playlist", {
            playlistId,
            videoId: dup.id,
            setVideoId: dup.set_video_id,
          });
          removedSetIds.add(dup.set_video_id);
        } catch (err) {
          console.warn("[App] Falha ao remover duplicata da playlist:", dup.title, err);
        }
      }

      if (removedSetIds.size === 0) {
        showPlaylistToast("Não foi possível remover as duplicatas no momento.");
        return;
      }

      if (selectedPlaylistRef.current?.id === playlistId) {
        setPlaylistTracks((prev) => {
          const next = prev.filter(
            (t) => !t.set_video_id || !removedSetIds.has(t.set_video_id)
          );
          LocalCacheService.saveCachedPlaylistTracks(playlistId, next);
          setPlaylists((prevPlaylists) => {
            const updated = prevPlaylists.map((p) =>
              p.id === playlistId ? syncPlaylistTrackCount(p, next.length) : p
            );
            LocalCacheService.saveCachedPlaylists(updated);
            return updated;
          });
          setSelectedPlaylist((prevSel) =>
            prevSel && prevSel.id === playlistId
              ? syncPlaylistTrackCount(prevSel, next.length)
              : prevSel
          );
          return next;
        });
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("tetplayer:library-tracks-changed"));
      }

      showPlaylistToast(
        `${removedSetIds.size} ${
          removedSetIds.size === 1 ? "duplicata removida" : "duplicatas removidas"
        } de "${targetPlaylist.title}"!`
      );
    },
    [showPlaylistToast]
  );

  const handleSearch = useCallback(async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const q = (customQuery !== undefined ? customQuery : searchQuery).trim();
    if (!q) return;

    const reqId = ++searchRequestIdRef.current;
    setIsSearching(true);
    setHasSearched(true);
    setSearchError(null);
    setActiveTab("search");
    setErrorMessage(null);

    // Se estiver offline (real ou simulado), busca apenas nas faixas e álbuns baixados localmente
    if (!isOnline) {
      try {
        const queryLower = q.toLowerCase();
        const downloaded = await DownloadsService.getDownloadedTracks();
        if (searchRequestIdRef.current !== reqId) return;
        const matchedTracks: Track[] = downloaded
          .filter(
            (t) =>
              t.title.toLowerCase().includes(queryLower) ||
              t.artist.toLowerCase().includes(queryLower)
          )
          .map((d) => ({
            id: d.video_id,
            title: d.title,
            artist: d.artist,
            duration_seconds: d.duration_seconds,
            duration: d.duration_seconds
              ? `${Math.floor(d.duration_seconds / 60)}:${String(d.duration_seconds % 60).padStart(2, "0")}`
              : "",
            artwork_url: d.artwork_url,
          }));

        const matchedAlbums = albums.filter(
          (a) =>
            DownloadsService.isCollectionAvailableOffline(a.id) &&
            (a.title.toLowerCase().includes(queryLower) ||
              a.artist.toLowerCase().includes(queryLower))
        );
        setSearchResults(matchedTracks);
        setSearchAlbums(matchedAlbums);
        showPlaylistToast(
          matchedTracks.length > 0 || matchedAlbums.length > 0
            ? `Modo Offline: ${matchedTracks.length} faixas e ${matchedAlbums.length} álbuns locais encontrados.`
            : `Modo Offline: Nenhuma faixa baixada encontrada para "${q}".`
        );
      } catch (err) {
        if (searchRequestIdRef.current === reqId) {
          setErrorMessage(`Erro na busca local offline: ${String(err)}`);
        }
      } finally {
        if (searchRequestIdRef.current === reqId) {
          setIsSearching(false);
        }
      }
      return;
    }

    try {
      const [tracks, albumsResult] = await Promise.all([
        invoke<Track[]>("search_tracks", { query: q }),
        invoke<Album[]>("search_albums", { query: q }).catch((err) => {
          console.warn("Falha ao buscar álbuns:", err);
          return [] as Album[];
        }),
      ]);
      if (searchRequestIdRef.current !== reqId) return;
      setSearchResults(tracks);
      setSearchAlbums(albumsResult);
    } catch (err) {
      if (searchRequestIdRef.current === reqId) {
        const msg = humanizeApiError(err, "Erro ao realizar a busca no YouTube Music.");
        setSearchError(msg);
        setErrorMessage(msg);
      }
    } finally {
      if (searchRequestIdRef.current === reqId) {
        setIsSearching(false);
      }
    }
  }, [searchQuery, isOnline, albums, showPlaylistToast, setErrorMessage]);

  const handleBackToPlaylists = useCallback(() => {
    pushHistoryEntry({
      tab: "library",
      playlist: null,
      album: null,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled((libraryScrollPosRef.current || 0) > 120);
    setSelectedPlaylist(null);
    closeNowPlaying();
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = libraryScrollPosRef.current;
    });
  }, [mainScrollRef, playlistScrollPosRef, closeNowPlaying, pushHistoryEntry]);

  const handleBackToAlbums = useCallback(() => {
    pushHistoryEntry({
      tab: "library",
      playlist: null,
      album: null,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled((libraryScrollPosRef.current || 0) > 120);
    setSelectedAlbum(null);
    setAlbumDetail(null);
    closeNowPlaying();
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = libraryScrollPosRef.current;
    });
  }, [mainScrollRef, playlistScrollPosRef, closeNowPlaying, pushHistoryEntry]);

  const handleBackFromArtist = useCallback(() => {
    pushHistoryEntry({
      tab: "library",
      playlist: null,
      album: null,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled((libraryScrollPosRef.current || 0) > 120);
    setSelectedArtist(null);
    setArtistDetail(null);
    closeNowPlaying();
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = libraryScrollPosRef.current;
    });
  }, [mainScrollRef, playlistScrollPosRef, closeNowPlaying, pushHistoryEntry]);

  const handleSidebarTabChange = useCallback((tab: ActiveTab) => {
    pushHistoryEntry({
      tab,
      playlist: null,
      album: null,
      artist: null,
      searchQuery: searchQueryRef.current,
    });
    playlistScrollPosRef.current = 0;
    setIsHeaderScrolled(false);
    setActiveTab(tab);
    setSelectedArtist(null);
    setArtistDetail(null);
    if (tab === "library") {
      setSelectedPlaylist(null);
      setSelectedAlbum(null);
      setAlbumDetail(null);
    }
    closeNowPlaying();
  }, [playlistScrollPosRef, closeNowPlaying, pushHistoryEntry]);

  // Navegação Determinística do Histórico (guard síncrono sem janela cega de timeout)
  const navigateToHistoryEntry = useCallback(
    (target: NavigationHistoryEntry) => {
      isHistoryNavigatingRef.current = true;
      try {
        closeNowPlaying();

        if (target.tab === "library") {
          setActiveTab("library");
          if (target.artist) {
            handleSelectArtist(target.artist);
          } else if (target.playlist) {
            handleSelectPlaylist(target.playlist);
          } else if (target.album) {
            handleSelectAlbum(target.album);
          } else {
            setSelectedPlaylist(null);
            setSelectedAlbum(null);
            setAlbumDetail(null);
            setSelectedArtist(null);
            setArtistDetail(null);
            playlistScrollPosRef.current = 0;
            requestAnimationFrame(() => {
              if (mainScrollRef.current) mainScrollRef.current.scrollTop = libraryScrollPosRef.current;
            });
          }
        } else if (target.tab === "search") {
          setActiveTab("search");
          setSelectedPlaylist(null);
          setSelectedAlbum(null);
          setAlbumDetail(null);
          setSelectedArtist(null);
          setArtistDetail(null);
          if (target.searchQuery !== undefined) {
            setSearchQuery(target.searchQuery);
            if (target.searchQuery.trim().length > 0) {
              handleSearch(undefined, target.searchQuery);
            }
          }
        } else if (target.tab === "stats") {
          setActiveTab("stats");
          setSelectedPlaylist(null);
          setSelectedAlbum(null);
          setAlbumDetail(null);
          setSelectedArtist(null);
          setArtistDetail(null);
        }
      } finally {
        isHistoryNavigatingRef.current = false;
      }
    },
    [
      closeNowPlaying,
      handleSelectArtist,
      handleSelectPlaylist,
      handleSelectAlbum,
      handleSearch,
      mainScrollRef,
      playlistScrollPosRef,
    ]
  );

  const handleGoBack = useCallback(() => {
    const { stack, index } = historyStateRef.current;
    if (index <= 0) return;
    const targetIdx = index - 1;
    const target = stack[targetIdx];
    if (!target) return;

    setHistoryState((prev) => ({ ...prev, index: targetIdx }));
    navigateToHistoryEntry(target);
  }, [navigateToHistoryEntry]);

  const handleGoForward = useCallback(() => {
    const { stack, index } = historyStateRef.current;
    if (index >= stack.length - 1) return;
    const targetIdx = index + 1;
    const target = stack[targetIdx];
    if (!target) return;

    setHistoryState((prev) => ({ ...prev, index: targetIdx }));
    navigateToHistoryEntry(target);
  }, [navigateToHistoryEntry]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (isInput) return;

      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleGoBack();
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        handleGoForward();
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        handleGoBack();
      } else if (e.button === 4) {
        e.preventDefault();
        handleGoForward();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [handleGoBack, handleGoForward]);

  // Reprodução de Álbuns e coleções
  const handlePlayAlbum = useCallback(
    (tracks: Track[], startIndex = 0, shuffle = false, collectionId?: string) => {
      if (!tracks || tracks.length === 0) return;
      let queue = !NetworkService.isOnline()
        ? tracks.filter((t) => DownloadsService.isDownloaded(t.id))
        : [...tracks];
      if (queue.length === 0) {
        queue = [...tracks];
      }
      let startIdx = Math.min(startIndex, Math.max(0, queue.length - 1));
      if (shuffle) {
        for (let i = queue.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [queue[i], queue[j]] = [queue[j], queue[i]];
        }
        startIdx = 0;
      }
      const trackToPlay = queue[startIdx] || queue[0];
      playTrackWithQueue(trackToPlay, queue, startIdx, collectionId ?? selectedAlbum?.id);
    },
    [playTrackWithQueue, selectedAlbum]
  );

  const handlePlayArtistTracks = useCallback(
    (tracks: Track[], startIndex = 0, shuffle = false) => {
      handlePlayAlbum(tracks, startIndex, shuffle, artistDetail?.id || selectedArtist?.id);
    },
    [handlePlayAlbum, artistDetail?.id, selectedArtist?.id]
  );

  const handleOpenCommandPalette = useCallback(() => setIsCommandPaletteOpen(true), []);
  const handleCloseCommandPalette = useCallback(() => setIsCommandPaletteOpen(false), []);
  const handleOpenCreatePlaylist = useCallback(() => setIsCreatePlaylistOpen(true), []);
  const handleOpenSettings = useCallback(() => setIsSettingsOpen(true), []);
  const handleCloseSettings = useCallback(() => setIsSettingsOpen(false), []);
  const handleOpenQueue = useCallback(() => openNowPlaying("queue"), [openNowPlaying]);
  const handleOpenLyrics = useCallback(() => openNowPlaying("lyrics"), [openNowPlaying]);
  const handleSearchFromPalette = useCallback(
    (q: string) => {
      setSearchQuery(q);
      handleSearch(undefined, q);
    },
    [handleSearch]
  );

  const handlePlayAlbumTrack = useCallback(
    (track: Track, index: number, customQueue?: Track[]) => {
      const queue = customQueue || albumDetail?.tracks || [track];
      playTrackWithQueue(track, queue, index, selectedAlbum?.id);
    },
    [albumDetail, playTrackWithQueue, selectedAlbum]
  );

  const handlePlayAlbumQuick = useCallback(
    async (album: Album, e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        const cached = LocalCacheService.getCachedAlbumDetail(album.id);
        if (cached && cached.tracks.length > 0) {
          const playable = !NetworkService.isOnline()
            ? cached.tracks.filter((t) => DownloadsService.isDownloaded(t.id))
            : cached.tracks;
          const queue = playable.length > 0 ? playable : cached.tracks;
          playTrackWithQueue(queue[0], queue, 0, album.id);
          return;
        }
        if (!NetworkService.isOnline()) return;
        const detail = await invoke<AlbumDetail>("get_album_details", {
          browseId: album.id,
        });
        if (detail && detail.tracks && detail.tracks.length > 0) {
          LocalCacheService.saveCachedAlbumDetail(album.id, detail);
          playTrackWithQueue(detail.tracks[0], detail.tracks, 0, album.id);
        }
      } catch (err) {
        console.error("Erro ao reproduzir álbum rapidamente:", err);
      }
    },
    [playTrackWithQueue]
  );

  const handlePlayPlaylistQuick = useCallback(
    async (playlist: Playlist, e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        const cached = LocalCacheService.getCachedPlaylistTracks(playlist.id);
        if (cached && cached.length > 0) {
          const playable = !NetworkService.isOnline()
            ? cached.filter((t) => DownloadsService.isDownloaded(t.id))
            : cached;
          const queue = playable.length > 0 ? playable : cached;
          playTrackWithQueue(queue[0], queue, 0, playlist.id);
          return;
        }
        if (!NetworkService.isOnline()) return;
        const tracks = await invoke<Track[]>("get_playlist_tracks", {
          playlistId: playlist.id,
        });
        if (tracks && tracks.length > 0) {
          LocalCacheService.saveCachedPlaylistTracks(playlist.id, tracks);
          playTrackWithQueue(tracks[0], tracks, 0, playlist.id);
        }
      } catch (err) {
        console.error("Erro ao reproduzir playlist rapidamente:", err);
      }
    },
    [playTrackWithQueue]
  );

  const handleTogglePinPlaylist = useCallback((playlistId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPinnedPlaylistIds((prev) => {
      let updated: string[];
      if (prev.includes(playlistId)) {
        updated = prev.filter((id) => id !== playlistId);
      } else {
        updated = [...prev, playlistId];
      }
      try {
        localStorage.setItem(
          "tetplayer_pinned_playlists",
          JSON.stringify(updated)
        );
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  // Handlers para Ações do Menu de Contexto de Coleção (Playlists e Álbuns)
  const handlePlayCollectionFromMenu = useCallback(
    async (item: CollectionContextItem, shuffle = false) => {
      if (item.kind === "playlist") {
        try {
          const cached = LocalCacheService.getCachedPlaylistTracks(item.playlist.id);
          let tracks = cached;
          if (!tracks || tracks.length === 0) {
            tracks = await invoke<Track[]>("get_playlist_tracks", {
              playlistId: item.playlist.id,
            });
            if (tracks && tracks.length > 0) {
              LocalCacheService.saveCachedPlaylistTracks(item.playlist.id, tracks);
            }
          }
          if (tracks && tracks.length > 0) {
            const isOffline = !NetworkService.isOnline();
            const playable = isOffline
              ? tracks.filter((t) => DownloadsService.isDownloaded(t.id))
              : tracks;
            const finalTracks = playable.length > 0 ? playable : tracks;

            let queue = [...finalTracks];
            let startIdx = 0;
            if (shuffle) {
              for (let i = queue.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [queue[i], queue[j]] = [queue[j], queue[i]];
              }
            }
            playTrackWithQueue(queue[0], queue, startIdx, item.playlist.id);
          }
        } catch (err) {
          console.error("Erro ao reproduzir playlist via menu de contexto:", err);
        }
      } else {
        try {
          const cached = LocalCacheService.getCachedAlbumDetail(item.album.id);
          let tracks = cached?.tracks;
          if (!tracks || tracks.length === 0) {
            const detail = await invoke<AlbumDetail>("get_album_details", {
              browseId: item.album.id,
            });
            if (detail && detail.tracks && detail.tracks.length > 0) {
              LocalCacheService.saveCachedAlbumDetail(item.album.id, detail);
              tracks = detail.tracks;
            }
          }
          if (tracks && tracks.length > 0) {
            handlePlayAlbum(tracks, 0, shuffle, item.album.id);
          }
        } catch (err) {
          console.error("Erro ao reproduzir álbum via menu de contexto:", err);
        }
      }
    },
    [playTrackWithQueue, handlePlayAlbum]
  );

  const handleAddToQueueFromMenu = useCallback(
    async (item: CollectionContextItem) => {
      const isOffline = !NetworkService.isOnline();
      const enqueueAvailable = (tracks: Track[]) => {
        const playable = isOffline
          ? tracks.filter((t) => DownloadsService.isDownloaded(t.id))
          : tracks;
        if (playable.length > 0) {
          handleAddTracksToQueue(playable);
        } else if (isOffline) {
          showPlaylistToast("Nenhuma música desta coleção está disponível offline.");
        }
      };

      if (item.kind === "playlist") {
        try {
          const cached = LocalCacheService.getCachedPlaylistTracks(item.playlist.id);
          let tracks = cached;
          if ((!tracks || tracks.length === 0) && !isOffline) {
            tracks = await invoke<Track[]>("get_playlist_tracks", {
              playlistId: item.playlist.id,
            });
            if (tracks && tracks.length > 0) {
              LocalCacheService.saveCachedPlaylistTracks(item.playlist.id, tracks);
            }
          }
          if (tracks && tracks.length > 0) {
            enqueueAvailable(tracks);
          }
        } catch (err) {
          console.error("Erro ao adicionar playlist à fila:", err);
        }
      } else {
        try {
          const cached = LocalCacheService.getCachedAlbumDetail(item.album.id);
          let tracks = cached?.tracks;
          if ((!tracks || tracks.length === 0) && !isOffline) {
            const detail = await invoke<AlbumDetail>("get_album_details", {
              browseId: item.album.id,
            });
            if (detail && detail.tracks && detail.tracks.length > 0) {
              LocalCacheService.saveCachedAlbumDetail(item.album.id, detail);
              tracks = detail.tracks;
            }
          }
          if (tracks && tracks.length > 0) {
            enqueueAvailable(tracks);
          }
        } catch (err) {
          console.error("Erro ao adicionar álbum à fila:", err);
        }
      }
    },
    [handleAddTracksToQueue, showPlaylistToast]
  );

  const handleTogglePinFromMenu = useCallback(
    (item: CollectionContextItem) => {
      handleTogglePinPlaylist(
        item.kind === "playlist" ? item.playlist.id : item.album.id
      );
    },
    [handleTogglePinPlaylist]
  );


  const handleDownloadCollectionFromMenu = useCallback(
    async (item: CollectionContextItem) => {
      const isPlaylist = item.kind === "playlist";
      const id = isPlaylist ? item.playlist.id : item.album.id;
      const title = isPlaylist ? item.playlist.title : item.album.title;

      try {
        let tracks: Track[] | null = null;
        if (isPlaylist) {
          tracks = LocalCacheService.getCachedPlaylistTracks(id);
          if (!tracks || tracks.length === 0) {
            tracks = await invoke<Track[]>("get_playlist_tracks", { playlistId: id });
            if (tracks && tracks.length > 0) {
              LocalCacheService.saveCachedPlaylistTracks(id, tracks);
            }
          }
        } else {
          const cached = LocalCacheService.getCachedAlbumDetail(id);
          tracks = cached?.tracks || null;
          if (!tracks || tracks.length === 0) {
            const detail = await invoke<AlbumDetail>("get_album_details", { browseId: id });
            if (detail && detail.tracks && detail.tracks.length > 0) {
              LocalCacheService.saveCachedAlbumDetail(id, detail);
              tracks = detail.tracks;
            }
          }
        }

        if (!tracks || tracks.length === 0) {
          showPlaylistToast("Nenhuma faixa encontrada para download nesta coleção.");
          return;
        }

        const stats = DownloadsService.getPlaylistDownloadStats(tracks, id);
        if (stats.isAllDownloaded) {
          await DownloadsService.downloadPlaylist(id, tracks);
          showPlaylistToast(`Todas as faixas de "${title}" já estão baixadas offline!`);
          return;
        }

        const remaining = tracks.length - stats.downloaded;
        showPlaylistToast(`Baixando ${remaining} músicas de "${title}" para ouvir offline...`);
        const result = await DownloadsService.downloadPlaylist(id, tracks);
        if (result.completed > 0) {
          showPlaylistToast(`Download de "${title}" concluído (${result.completed} faixas salvas)!`);
        } else if (result.failed > 0) {
          showPlaylistToast(`Não foi possível baixar as faixas de "${title}".`);
        }
      } catch (err) {
        console.warn("[App] Erro ao baixar coleção para offline:", err);
        showPlaylistToast("Falha ao baixar músicas para reprodução offline.");
      }
    },
    [showPlaylistToast]
  );

  const handleRemoveCollectionDownloadsFromMenu = useCallback(
    async (item: CollectionContextItem) => {
      const isPlaylist = item.kind === "playlist";
      const id = isPlaylist ? item.playlist.id : item.album.id;
      const title = isPlaylist ? item.playlist.title : item.album.title;

      try {
        let tracks: Track[] | null = null;
        if (isPlaylist) {
          if (id === "OFFLINE_DOWNLOADS") {
            const downloadedList = await DownloadsService.getDownloadedTracks();
            tracks = downloadedList.map((d) => ({
              id: d.video_id,
              title: d.title,
              artist: d.artist,
              artwork_url: d.artwork_url,
              duration_seconds: d.duration_seconds,
            }));
          } else {
            tracks = LocalCacheService.getCachedPlaylistTracks(id);
            if (!tracks || tracks.length === 0) {
              tracks = await invoke<Track[]>("get_playlist_tracks", { playlistId: id });
            }
          }
        } else {
          const cached = LocalCacheService.getCachedAlbumDetail(id);
          tracks = cached?.tracks || null;
          if (!tracks || tracks.length === 0) {
            const detail = await invoke<AlbumDetail>("get_album_details", { browseId: id });
            tracks = detail?.tracks || null;
          }
        }

        if (!tracks || tracks.length === 0) {
          showPlaylistToast(`Nenhuma música encontrada para remover de "${title}".`);
          return;
        }

        const count = await DownloadsService.removePlaylistDownloads(tracks, id);
        if (count > 0) {
          showPlaylistToast(`Downloads de "${title}" removidos (${count} ${count > 1 ? "músicas apagadas" : "música apagada"} do disco).`);
        } else {
          showPlaylistToast(`Nenhuma faixa offline pendente para remoção em "${title}".`);
        }
      } catch (err) {
        console.warn("[App] Erro ao remover downloads da coleção:", err);
        showPlaylistToast("Falha ao remover músicas baixadas.");
      }
    },
    [showPlaylistToast]
  );

  const handleAddAlbumToPlaylistFromMenu = useCallback(
    async (album: Album) => {
      try {
        const cached = LocalCacheService.getCachedAlbumDetail(album.id);
        let tracks = cached?.tracks;
        if (!tracks || tracks.length === 0) {
          const detail = await invoke<AlbumDetail>("get_album_details", {
            browseId: album.id,
          });
          if (detail && detail.tracks) {
            LocalCacheService.saveCachedAlbumDetail(album.id, detail);
            tracks = detail.tracks;
          }
        }
        if (tracks && tracks.length > 0) {
          setAddToPlaylistBatch({
            tracks,
            albumTitle: album.title,
          });
        }
      } catch (err) {
        console.error("Erro ao carregar faixas do álbum para adicionar à playlist:", err);
      }
    },
    []
  );

  return (
    <div
      className={`w-screen h-screen select-none overflow-hidden relative ${isMiniPlayer ? "bg-transparent" : "bg-[#0b0c10]"
        }`}
    >
      {/* Modo Mini Player Flutuante (Sugestão 2.1) */}
      {isMiniPlayer && <MiniPlayer />}

      {/* Interface Completa do TetPlayer (oculta visualmente quando em modo mini player sem recarregar o DOM) */}
      <div
        className={`flex-col h-full w-full bg-[#0b0c10] text-[#e0e2ec] overflow-hidden relative ${isMiniPlayer ? "hidden" : "flex"
          }`}
      >
        {/* Fundo Dinâmico Aurora de Alta Resolução (radial-gradient puro sem filter:blur — zero artefatos WebView2) */}
        {auroraIntensity > 0 && (
          <div
            className="fixed inset-0 pointer-events-none overflow-hidden z-0 transition-opacity duration-300"
            style={{ opacity: auroraIntensity / 100 }}
          >
            <div className="absolute -top-[18%] -left-[12%] w-[68vw] h-[68vw] aurora-blob-1 opacity-90" />
            <div className="absolute top-[12%] -right-[12%] w-[62vw] h-[62vw] aurora-blob-2 opacity-80" />
            <div className="absolute -bottom-[18%] left-[18%] w-[58vw] h-[58vw] aurora-blob-3 opacity-85" />
            <div className="absolute inset-0 bg-[#0b0c10]/45" />
          </div>
        )}

        {/* Barra de Título Customizada */}
        <TitleBar
          activeTab={activeTab}
          selectedPlaylist={selectedPlaylist}
          selectedAlbum={selectedAlbum}
          selectedArtist={selectedArtist}
          isNowPlayingOpen={isNowPlayingOpen}
          nowPlayingTab={nowPlayingTab}
          nowPlayingMediaMode={nowPlayingMediaMode}
          showLyrics={showLyrics}
          canGoBack={historyState.index > 0}
          canGoForward={historyState.index < historyState.stack.length - 1}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          isHeaderScrolled={isHeaderScrolled}
          onOpenCommandPalette={handleOpenCommandPalette}
          onOpenShortcutsHelp={() => setIsShortcutsHelpOpen(true)}
        />

        {/* Corpo Principal (Sidebar + Conteúdo Central) */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <Sidebar
            activeTab={activeTab}
            setActiveTab={handleSidebarTabChange}
            playlists={displayedPlaylists}
            isLoadingPlaylists={isLoadingPlaylists}
            onRefreshPlaylists={loadPlaylists}
            onCreatePlaylist={handleOpenCreatePlaylist}
            selectedPlaylist={selectedPlaylist}
            onSelectPlaylist={handleSelectPlaylist}
            albums={displayedAlbums}
            isLoadingAlbums={isLoadingAlbums}
            onRefreshAlbums={loadAlbums}
            selectedAlbum={selectedAlbum}
            onSelectAlbum={handleSelectAlbum}
            onPlayPlaylistQuick={handlePlayPlaylistQuick}
            onPlayAlbumQuick={handlePlayAlbumQuick}
            activeCollectionId={activeCollectionId}
            isPlaying={isPlaying}
            onTogglePlayPause={togglePlayPause}
            auth={auth}
            isCheckingAuth={isCheckingAuth}
            onRefreshAuth={handleRefreshAuth}
            onGoogleLogin={handleGoogleLogin}
            onOpenSettings={handleOpenSettings}
            playlistHistory={playlistHistory}
            pinnedPlaylistIds={pinnedPlaylistIds}
            setPinnedPlaylistIds={setPinnedPlaylistIds}
            hideCollectionFilterPills={
              activeTab === "library" &&
              !selectedPlaylist &&
              !selectedAlbum &&
              !selectedArtist
            }
            externalFilterMode={librarySection}
          />

          {/* Área Central */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
            {singleInstanceNotice && (
              <div
                role="status"
                aria-live="polite"
                className="m-6 mb-0 bg-amber-950/80 border border-amber-600/80 text-amber-200 text-xs px-4 py-3 rounded-xl flex items-center gap-3 shrink-0 shadow-xl shadow-amber-950/50 backdrop-blur-md"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold text-white">Aplicativo já em execução</p>
                  <p className="text-[11px] text-amber-300/90">{singleInstanceNotice}</p>
                </div>
                <button
                  onClick={() => setSingleInstanceNotice(null)}
                  className="text-amber-400 hover:text-white text-xs underline cursor-pointer"
                >
                  Entendi
                </button>
              </div>
            )}

            {errorMessage && (
              <div className="m-6 mb-0 bg-red-950/40 border border-red-800/60 text-red-300 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shrink-0 animate-view-fade">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span className="flex-1">{humanizeApiError(errorMessage)}</span>
                <button
                  onClick={() => setErrorMessage(null)}
                  className="text-red-400 hover:text-white text-xs underline cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Conteúdo com Scroll da Playlist, Busca ou TetStats */}
            <main
              ref={mainScrollRef as React.RefObject<HTMLDivElement>}
              inert={isNowPlayingOpen && !isDrawerClosing ? true : undefined}
              onScroll={(e) => {
                const top = e.currentTarget.scrollTop;
                playlistScrollPosRef.current = top;
                const scrolled = top > 120;
                setIsHeaderScrolled((prev) => (prev !== scrolled ? scrolled : prev));
              }}
              className="flex-1 overflow-y-auto p-6 space-y-6 block"
            >
              <div
                key={
                  activeTab === "library"
                    ? selectedArtist
                      ? `artist-${selectedArtist.id || selectedArtist.name}`
                      : selectedPlaylist
                        ? `playlist-${selectedPlaylist.id}`
                        : selectedAlbum
                          ? `album-${selectedAlbum.id}`
                          : `library-${librarySection}`
                    : activeTab
                }
                className="animate-view-fade space-y-6"
              >
                {activeTab === "library" && (
                  <>
                    {selectedArtist ? (
                      <ArtistDetailView
                        artistName={selectedArtist.name}
                        artistId={selectedArtist.id}
                        artistDetail={artistDetail}
                        isLoading={isLoadingArtistDetail}
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        loadingTrackId={loadingTrackId}
                        onBack={handleBackFromArtist}
                        onPlayArtistTracks={handlePlayArtistTracks}
                        onPlayTrack={(track, idx, customQueue) =>
                          playTrackWithQueue(
                            track,
                            customQueue || artistDetail?.tracks || [track],
                            idx,
                            artistDetail?.id || selectedArtist.id
                          )
                        }
                        onTogglePlayPause={togglePlayPause}
                        onSelectAlbum={handleSelectAlbum}
                        onPlayAlbumQuick={handlePlayAlbumQuick}
                        pinnedAlbumIds={pinnedPlaylistIds}
                        onTogglePinAlbum={handleTogglePinPlaylist}
                        scrollRef={mainScrollRef}
                        error={artistDetailError}
                        onRetry={() => handleSelectArtist(selectedArtist)}
                      />
                    ) : selectedPlaylist ? (
                      <PlaylistDetailView
                        playlist={selectedPlaylist}
                        tracks={playlistTracks}
                        isLoadingTracks={isLoadingPlaylistTracks}
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        loadingTrackId={loadingTrackId}
                        onBack={handleBackToPlaylists}
                        onEditPlaylist={(pl) => setEditingPlaylist(pl)}
                        onDeletePlaylist={(pl) => setDeletingPlaylist(pl)}
                        onReorderTrack={handleReorderPlaylistTrack}
                        onRemoveDuplicateTracks={handleRemoveDuplicateTracks}
                        isPinned={pinnedPlaylistIds.includes(selectedPlaylist.id)}
                        onTogglePin={() => handleTogglePinPlaylist(selectedPlaylist.id)}
                        onShufflePlaylist={(customTracks) => {
                          const rawQueue =
                            customTracks && customTracks.length > 0 ? customTracks : playlistTracks;
                          const queue = !NetworkService.isOnline()
                            ? rawQueue.filter((t) => DownloadsService.isDownloaded(t.id))
                            : rawQueue;
                          const finalQueue = [...(queue.length > 0 ? queue : rawQueue)];
                          if (finalQueue.length > 0) {
                            for (let i = finalQueue.length - 1; i > 0; i--) {
                              const j = Math.floor(Math.random() * (i + 1));
                              [finalQueue[i], finalQueue[j]] = [finalQueue[j], finalQueue[i]];
                            }
                            markPlaylistListened(selectedPlaylist.id);
                            playTrackWithQueue(
                              finalQueue[0],
                              finalQueue,
                              0,
                              selectedPlaylist.id
                            );
                          }
                        }}
                        onPlayPlaylist={(customTracks) => {
                          const rawQueue =
                            customTracks && customTracks.length > 0 ? customTracks : playlistTracks;
                          const queue = !NetworkService.isOnline()
                            ? rawQueue.filter((t) => DownloadsService.isDownloaded(t.id))
                            : rawQueue;
                          const finalQueue = queue.length > 0 ? queue : rawQueue;
                          if (finalQueue.length > 0) {
                            markPlaylistListened(selectedPlaylist.id);
                            playTrackWithQueue(
                              finalQueue[0],
                              finalQueue,
                              0,
                              selectedPlaylist.id
                            );
                          }
                        }}
                        onPlayTrack={(track, idx, customQueue) =>
                          playTrackWithQueue(
                            track,
                            customQueue || playlistTracks,
                            idx,
                            selectedPlaylist.id
                          )
                        }
                        onTogglePlayPause={togglePlayPause}
                        scrollRef={mainScrollRef}
                        error={playlistTracksError}
                        onRetry={() => handleSelectPlaylist(selectedPlaylist)}
                      />
                    ) : selectedAlbum ? (
                      <AlbumDetailView
                        album={selectedAlbum}
                        albumDetail={albumDetail}
                        isLoading={isLoadingAlbumDetail}
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        loadingTrackId={loadingTrackId}
                        onBack={handleBackToAlbums}
                        onPlayAlbum={handlePlayAlbum}
                        onPlayTrack={handlePlayAlbumTrack}
                        onTogglePlayPause={togglePlayPause}
                        onSelectRelatedAlbum={handleSelectAlbum}
                        onPlayAlbumQuick={handlePlayAlbumQuick}
                        pinnedAlbumIds={pinnedPlaylistIds}
                        onTogglePinAlbum={handleTogglePinPlaylist}
                        scrollRef={mainScrollRef}
                        error={albumDetailError}
                        onRetry={() => handleSelectAlbum(selectedAlbum)}
                      />
                    ) : (
                      <div className="space-y-6">
                        {/* Barra de Ferramentas Unificada da Biblioteca em Linha Única (sem duplicar + e Sincronizar da Sidebar) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/5">
                          {/* Segmented Control Limpo: Tudo | Playlists | Álbuns (Animação de Slide 144 FPS) */}
                          <div className="relative inline-flex items-center p-1 bg-[#12141f] border border-[#272c3f] rounded-xl select-none shrink-0">
                            <div
                              className="absolute top-1 bottom-1 w-[86px] rounded-lg bg-[var(--accent)] shadow-md shadow-[var(--accent-glow)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none will-change-transform"
                              style={{
                                transform:
                                  librarySection === "all"
                                    ? "translate3d(0px, 0, 0)"
                                    : librarySection === "playlists"
                                      ? "translate3d(86px, 0, 0)"
                                      : "translate3d(172px, 0, 0)",
                              }}
                            />

                            <button
                              type="button"
                              onClick={() => setLibrarySection("all")}
                              title={`Tudo (${displayedPlaylists.length + displayedAlbums.length} itens)`}
                              className={`relative z-10 w-[86px] flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${librarySection === "all"
                                ? "text-white font-bold"
                                : "text-[#8c91a4] hover:text-white"
                                }`}
                            >
                              <LayoutGrid className="w-3.5 h-3.5" />
                              <span>Tudo</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setLibrarySection("playlists")}
                              title={`Playlists (${displayedPlaylists.length})`}
                              className={`relative z-10 w-[86px] flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${librarySection === "playlists"
                                ? "text-white font-bold"
                                : "text-[#8c91a4] hover:text-white"
                                }`}
                            >
                              <ListMusic className="w-3.5 h-3.5" />
                              <span>Playlists</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setLibrarySection("albums")}
                              title={`Álbuns (${displayedAlbums.length})`}
                              className={`relative z-10 w-[86px] flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${librarySection === "albums"
                                ? "text-white font-bold"
                                : "text-[#8c91a4] hover:text-white"
                                }`}
                            >
                              <Disc3 className="w-3.5 h-3.5" />
                              <span>Álbuns</span>
                            </button>
                          </div>

                          {/* Controles Exclusivos da Grade Principal: Busca Retrátil + Ordenação + Densidade */}
                          <div className="flex items-center gap-2 shrink-0">
                            {/* Busca Retrátil por Ícone (6.2.C.2) */}
                            {isLibrarySearchOpen || librarySearchQuery ? (
                              <div className="relative flex-1 sm:flex-initial sm:w-52 animate-view-fade">
                                <Search className="w-3.5 h-3.5 text-[#63697e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  ref={librarySearchInputRef}
                                  type="text"
                                  value={librarySearchQuery}
                                  onChange={(e) => setLibrarySearchQuery(e.target.value)}
                                  onBlur={() => {
                                    if (!librarySearchQuery.trim()) {
                                      setIsLibrarySearchOpen(false);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      setLibrarySearchQuery("");
                                      setIsLibrarySearchOpen(false);
                                    }
                                  }}
                                  placeholder={
                                    librarySection === "playlists"
                                      ? "Filtrar playlists..."
                                      : librarySection === "albums"
                                        ? "Filtrar álbuns ou artistas..."
                                        : "Filtrar biblioteca..."
                                  }
                                  aria-label="Filtrar na biblioteca"
                                  className="w-full bg-[#131622] border border-[var(--accent)] rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder-[#63697e] outline-none transition-colors"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLibrarySearchQuery("");
                                    setIsLibrarySearchOpen(false);
                                  }}
                                  aria-label="Limpar busca da biblioteca"
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#63697e] hover:text-white p-0.5 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsLibrarySearchOpen(true);
                                  setTimeout(() => librarySearchInputRef.current?.focus(), 0);
                                }}
                                title="Filtrar playlists e álbuns"
                                aria-label="Filtrar na biblioteca"
                                className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#131622] hover:bg-[#1a1e2c] border border-[#232738] text-[#8c91a4] hover:text-white transition-colors cursor-pointer"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Seletor de Ordenação Compacto da Biblioteca */}
                            <div
                              ref={librarySortDropdownRef}
                              className="relative flex items-center"
                            >
                              <button
                                type="button"
                                onClick={() => setIsLibrarySortOpen((prev) => !prev)}
                                title="Ordenar biblioteca"
                                aria-label="Ordenar biblioteca por"
                                aria-expanded={isLibrarySortOpen}
                                aria-haspopup="listbox"
                                className={`flex items-center justify-between gap-2 bg-[#131622] hover:bg-[#191d2c] border rounded-xl px-2.5 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer select-none ${isLibrarySortOpen
                                  ? "border-[var(--accent)] ring-1 ring-[var(--accent-glow)]/40"
                                  : "border-[#232738] hover:border-[#323850]"
                                  }`}
                              >
                                <ArrowUpDown className="w-3.5 h-3.5 text-[#8c91a4] shrink-0" />
                                <span className="truncate">
                                  {(
                                    [
                                      { value: "recent", label: "Recentes" },
                                      { value: "title", label: "A–Z" },
                                      { value: "artist", label: "Autor" },
                                      { value: "count_desc", label: "Tamanho" },
                                    ] as const
                                  ).find((o) => o.value === librarySortBy)?.label ||
                                    "Recentes"}
                                </span>
                                <ChevronDown
                                  className={`w-3.5 h-3.5 text-[#8c91a4] transition-transform duration-200 shrink-0 ${isLibrarySortOpen
                                    ? "rotate-180 text-[var(--accent-text)]"
                                    : ""
                                    }`}
                                />
                              </button>

                              {isLibrarySortOpen && (
                                <div
                                  role="listbox"
                                  aria-label="Opções de ordenação da biblioteca"
                                  className="absolute right-0 top-full mt-1.5 z-50 min-w-[205px] bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5 select-none animate-modal-in"
                                >
                                  {(
                                    [
                                      { value: "recent", label: "Recentes / Padrão" },
                                      { value: "title", label: "Título (A-Z)" },
                                      { value: "artist", label: "Artista / Autor (A-Z)" },
                                      { value: "count_desc", label: "Mais faixas / Ano" },
                                    ] as const
                                  ).map((opt) => {
                                    const isSelected = librarySortBy === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                          setLibrarySortBy(opt.value);
                                          setIsLibrarySortOpen(false);
                                        }}
                                        className={`flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${isSelected
                                          ? "bg-[var(--accent-subtle)] text-white border border-[var(--accent-border)] font-semibold shadow-sm"
                                          : "text-[#c4c8d8] hover:text-white hover:bg-white/5 border border-transparent"
                                          }`}
                                      >
                                        <span>{opt.label}</span>
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Alternador de Densidade da Grade: Confortável vs Compacto */}
                            <div
                              role="group"
                              aria-label="Densidade da grade"
                              className="inline-flex items-center p-0.5 bg-[#131622] border border-[#232738] rounded-xl"
                            >
                              <button
                                type="button"
                                onClick={() => handleSetLibraryDensity("comfortable")}
                                title="Grade Padrão (Cards maiores)"
                                aria-label="Grade padrão"
                                aria-pressed={libraryDensity === "comfortable"}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${libraryDensity === "comfortable"
                                  ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] border border-[var(--accent-border)] shadow-sm"
                                  : "text-[#71778c] hover:text-white border border-transparent"
                                  }`}
                              >
                                <LayoutGrid className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetLibraryDensity("compact")}
                                title="Grade Compacta (Mais itens por linha)"
                                aria-label="Grade compacta"
                                aria-pressed={libraryDensity === "compact"}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${libraryDensity === "compact"
                                  ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] border border-[var(--accent-border)] shadow-sm"
                                  : "text-[#71778c] hover:text-white border border-transparent"
                                  }`}
                              >
                                <Grid3x3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {librarySection === "all" ? (
                          <LibraryOverview
                            playlists={displayedPlaylists}
                            isLoadingPlaylists={isLoadingPlaylists}
                            albums={displayedAlbums}
                            isLoadingAlbums={isLoadingAlbums}
                            onRefreshAlbums={loadAlbums}
                            pinnedIds={pinnedPlaylistIds}
                            playlistHistory={playlistHistory}
                            activeCollectionId={activeCollectionId}
                            isPlaying={isPlaying}
                            onSelectPlaylist={handleSelectPlaylist}
                            onSelectAlbum={handleSelectAlbum}
                            onPlayPlaylistQuick={handlePlayPlaylistQuick}
                            onPlayAlbumQuick={handlePlayAlbumQuick}
                            onTogglePin={handleTogglePinPlaylist}
                            onTogglePlayPause={togglePlayPause}
                            onCreatePlaylist={handleOpenCreatePlaylist}
                            onSwitchSection={setLibrarySection}
                            searchQuery={librarySearchQuery}
                            sortBy={librarySortBy}
                            density={libraryDensity}
                            playlistsError={playlistsError}
                            onRetryPlaylists={loadPlaylists}
                          />
                        ) : librarySection === "playlists" ? (
                          <PlaylistGridView
                            playlists={displayedPlaylists}
                            isLoadingPlaylists={isLoadingPlaylists}
                            pinnedPlaylistIds={pinnedPlaylistIds}
                            onSelectPlaylist={handleSelectPlaylist}
                            onTogglePinPlaylist={handleTogglePinPlaylist}
                            onCreatePlaylist={handleOpenCreatePlaylist}
                            onPlayPlaylistQuick={handlePlayPlaylistQuick}
                            activeCollectionId={activeCollectionId}
                            isPlaying={isPlaying}
                            onTogglePlayPause={togglePlayPause}
                            playlistHistory={playlistHistory}
                            searchQuery={librarySearchQuery}
                            sortBy={librarySortBy}
                            density={libraryDensity}
                            hideHeader={true}
                            error={playlistsError}
                            onRetry={loadPlaylists}
                          />
                        ) : (
                          <AlbumGridView
                            albums={displayedAlbums}
                            isLoading={isLoadingAlbums}
                            onRefresh={loadAlbums}
                            onSelectAlbum={handleSelectAlbum}
                            onPlayAlbumQuick={handlePlayAlbumQuick}
                            pinnedAlbumIds={pinnedPlaylistIds}
                            onTogglePinAlbum={handleTogglePinPlaylist}
                            activeCollectionId={activeCollectionId}
                            isPlaying={isPlaying}
                            onTogglePlayPause={togglePlayPause}
                            playlistHistory={playlistHistory}
                            externalSearchQuery={librarySearchQuery}
                            externalSortBy={librarySortBy}
                            density={libraryDensity}
                            hideToolbar={true}
                          />
                        )}
                      </div>
                    )}
                  </>
                )}

                {activeTab === "search" && (
                  <SearchView
                    searchQuery={searchQuery}
                    setSearchQuery={(q) => {
                      setSearchQuery(q);
                      if (!q.trim()) {
                        setSearchResults([]);
                        setSearchAlbums([]);
                        setHasSearched(false);
                      }
                    }}
                    onSearch={handleSearch}
                    onQuickSearch={(q) => {
                      setSearchQuery(q);
                      handleSearch(undefined, q);
                    }}
                    isSearching={isSearching}
                    searchResults={searchResults}
                    searchAlbums={searchAlbums}
                    onSelectAlbum={handleSelectAlbum}
                    onPlayAlbumQuick={handlePlayAlbumQuick}
                    pinnedAlbumIds={pinnedPlaylistIds}
                    onTogglePinAlbum={handleTogglePinPlaylist}
                    playlists={displayedPlaylists}
                    currentTrack={currentTrack}
                    isPlaying={isPlaying}
                    loadingTrackId={loadingTrackId}
                    onPlayTrack={(track, idx) =>
                      playTrackWithQueue(track, searchResults, idx)
                    }
                    onTogglePlayPause={togglePlayPause}
                    scrollRef={mainScrollRef}
                    hasSearched={hasSearched}
                    error={searchError}
                    onRetry={() => handleSearch()}
                  />
                )}

                {activeTab === "stats" && (
                  <StatsView
                    onPlayTrack={(track, queue, index) =>
                      playTrackWithQueue(
                        track,
                        queue && queue.length > 0 ? queue : [track],
                        index ?? 0
                      )
                    }
                  />
                )}
              </div>
            </main>
          </div>

          {/* Gaveta de Reprodução em largura total (cobre Sidebar + Conteúdo Central estilo YT Music) */}
          {(isNowPlayingOpen || showLyrics || isDrawerClosing) && <NowPlayingDrawer />}
        </div>

        {/* Player Inferior Persistente (mantido montado para evitar reflow de 80px ao entrar/sair do Vinil; coberto pela camada z-[45] do Vinil) */}
        <div
          inert={
            (isNowPlayingOpen || showLyrics) && !isDrawerClosing && nowPlayingMediaMode === "vinyl"
              ? true
              : undefined
          }
          className="shrink-0"
        >
          <PlayerBar />
        </div>
      </div>

      {/* Modal de Nova Atualização na Branch Main */}
      {updateInfo && (
        <UpdateModal
          updateInfo={updateInfo}
          onClose={() => setUpdateInfo(null)}
        />
      )}

      {/* Modal Central de Configurações */}
      <SettingsModal
        isOpen={isSettingsOpen}
        initialTab={initialSettingsTab}
        onClose={() => {
          setInitialSettingsTab(undefined);
          handleCloseSettings();
        }}
        auth={auth}
        isCheckingAuth={isCheckingAuth}
        onRefreshAuth={handleRefreshAuth}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onForceAnonymous={handleGoogleLogout}
      />

      {/* Guia Rápido de Atalhos (?) — Item 4.6 */}
      <ShortcutsCheatsheetModal
        isOpen={isShortcutsHelpOpen}
        onClose={() => setIsShortcutsHelpOpen(false)}
        onCustomizeShortcuts={() => {
          setInitialSettingsTab("system");
          setIsSettingsOpen(true);
        }}
      />

      {/* Micro-OSD Translúcido de Atalhos — Item 2.15 */}
      <ShortcutOsd />

      {/* Paleta de Comandos Rápidos (Spotlight Musical Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={handleCloseCommandPalette}
        playlists={displayedPlaylists}
        albums={displayedAlbums}
        isPlaying={isPlaying}
        isShuffle={isShuffle}
        onSelectPlaylist={handleSelectPlaylist}
        onPlayPlaylistQuick={handlePlayPlaylistQuick}
        onSelectAlbum={handleSelectAlbum}
        onPlayAlbumQuick={handlePlayAlbumQuick}
        onSearchCatalog={handleSearchFromPalette}
        onTogglePlayPause={togglePlayPause}
        onNextTrack={handleNextTrack}
        onToggleShuffle={toggleShuffle}
        onToggleMiniPlayer={toggleMiniPlayer}
        onOpenQueue={handleOpenQueue}
        onOpenLyrics={handleOpenLyrics}
        onCreatePlaylist={handleOpenCreatePlaylist}
        onOpenSettings={handleOpenSettings}
      />

      {/* Modais de Manipulação de Playlists (Sugestão 2.4) */}
      <CreatePlaylistModal
        isOpen={isCreatePlaylistOpen}
        initialTitle={createPlaylistInitialTitle}
        onClose={() => {
          setIsCreatePlaylistOpen(false);
          setCreatePlaylistInitialTitle("");
          setPendingTracksForNewPlaylist(null);
        }}
        onCreate={handleCreatePlaylist}
      />

      <AddToPlaylistModal
        isOpen={!!addToPlaylistTrack || !!addToPlaylistBatch}
        track={addToPlaylistTrack}
        tracks={addToPlaylistBatch?.tracks}
        sourceAlbumTitle={addToPlaylistBatch?.albumTitle}
        playlists={playlists}
        onClose={() => {
          setAddToPlaylistTrack(null);
          setAddToPlaylistBatch(null);
        }}
        onAddToPlaylist={handleAddTrackToPlaylist}
        onCreateNewPlaylist={(suggestedTitle, albumTracks) => {
          setAddToPlaylistTrack(null);
          setAddToPlaylistBatch(null);
          setCreatePlaylistInitialTitle(suggestedTitle || "");
          setPendingTracksForNewPlaylist(albumTracks || null);
          setIsCreatePlaylistOpen(true);
        }}
      />

      <CollectionContextMenu
        item={collectionMenuState?.item || null}
        position={collectionMenuState?.position || null}
        onClose={() => setCollectionMenuState(null)}
        onPlay={handlePlayCollectionFromMenu}
        onAddToQueue={handleAddToQueueFromMenu}
        onTogglePin={handleTogglePinFromMenu}
        onAddAlbumToPlaylist={handleAddAlbumToPlaylistFromMenu}
        onEditPlaylist={(pl) => setEditingPlaylist(pl)}
        onDeletePlaylist={(pl) => setDeletingPlaylist(pl)}
        onDownloadCollection={handleDownloadCollectionFromMenu}
        onRemoveCollectionDownloads={handleRemoveCollectionDownloadsFromMenu}
      />

      <EditPlaylistModal
        isOpen={!!editingPlaylist}
        playlist={editingPlaylist}
        onClose={() => setEditingPlaylist(null)}
        onSave={handleEditPlaylistMetadata}
      />

      <ConfirmDeleteModal
        isOpen={!!deletingPlaylist}
        title="Excluir Playlist"
        itemName={deletingPlaylist?.title || ""}
        onClose={() => setDeletingPlaylist(null)}
        onConfirm={handleConfirmDeletePlaylist}
      />

      {/* Toast Feedback de Manipulação de Playlist */}
      {playlistToast && (
        <div className="fixed bottom-24 right-6 z-[75] flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#12141f] border border-[var(--accent)] text-white text-xs font-semibold shadow-2xl shadow-[var(--accent-glow)] animate-view-fade">
          <div className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
          <span>{playlistToast}</span>
        </div>
      )}
    </div>
  );
}
