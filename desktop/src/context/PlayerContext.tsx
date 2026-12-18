import React, {
  createContext,
  useContext,
  useState,
  useReducer,
  useRef,
  useMemo,
  useCallback,
  useEffect,
  useLayoutEffect,
  ReactNode,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Track, RepeatMode, NowPlayingTab, NowPlayingMediaMode, PlaybackSyncEvent } from "../types";
import { useYouTubePlayer, PLAYER_TIME_STORAGE_KEY } from "../hooks/useYouTubePlayer";
import { useAuroraColor, prefetchArtworkColors } from "../hooks/useAuroraColor";
import { prefetchStreamInfo } from "../services/streamCache";
import { useMediaSession } from "../hooks/useMediaSession";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { prefetchTrackLyrics } from "../hooks/useLyrics";
import { PlaybackProgressProvider } from "./PlaybackProgressContext";
import { playerReducer, createInitialQueueState, SESSION_STORAGE_KEY, StoredSessionData } from "./playerReducer";
import { TrackContextMenu, ContextMenuPosition } from "../components/ContextMenu/TrackContextMenu";
import { SettingsService, AccentTheme } from "../services/settings";
import { NetworkService } from "../services/network";
import { DownloadsService } from "../services/downloads";
import {
  MobileHubInfo,
  MobileHubService,
  MobileIncomingEvent,
  OutputRoute,
} from "../services/mobileHub";
import { MobileHubModal } from "../components/Modals/MobileHubModal";

interface PlayerContextType {
  currentTrack: Track | null;
  activeQueue: Track[];
  currentQueueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  loadingTrackId: string | null;
  errorMessage: string | null;
  setErrorMessage: (msg: string | null) => void;

  isShuffle: boolean;
  repeatMode: RepeatMode;
  crossfadeSeconds: number;
  setCrossfadeSeconds: (secs: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  cycleCrossfade: () => void;

  isAutoplayRadio: boolean;
  toggleAutoplayRadio: () => void;

  isMiniPlayer: boolean;
  toggleMiniPlayer: () => void;

  outputRoute: OutputRoute;
  setOutputRoute: (route: OutputRoute) => void;
  mobileHubInfo: MobileHubInfo | null;
  isMobileHubModalOpen: boolean;
  openMobileHubModal: () => void;
  closeMobileHubModal: () => void;

  isNowPlayingOpen: boolean;
  isDrawerClosing: boolean;
  nowPlayingTab: NowPlayingTab;
  nowPlayingMediaMode: NowPlayingMediaMode;
  setNowPlayingMediaMode: (mode: NowPlayingMediaMode) => void;
  getExactPlaybackTime: () => number;
  subscribePlaybackSync: (listener: (event: PlaybackSyncEvent) => void) => () => void;
  showLyrics: boolean;
  showPastTracks: boolean;
  setShowPastTracks: React.Dispatch<React.SetStateAction<boolean>>;
  toggleNowPlaying: () => void;
  openNowPlaying: (tab: NowPlayingTab) => void;
  closeNowPlaying: () => void;
  setNowPlayingTab: (tab: NowPlayingTab) => void;
  toggleShowLyrics: () => void;
  toggleShowQueue: () => void;

  playTrackWithQueue: (
    track: Track,
    queue: Track[],
    index: number,
    playlistId?: string
  ) => void;
  handlePlayFromQueue: (idx: number) => void;
  handleRemoveFromQueue: (idx: number, e?: React.MouseEvent) => void;
  handleClearUpcomingQueue: () => void;
  handleReorderQueue: (fromIndex: number, toIndex: number) => void;
  handleNextTrack: () => void;
  handlePrevTrack: () => void;
  togglePlayPause: () => void;
  handleSeekTo: (seconds: number) => void;
  handleVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  setVolume: (newVol: number) => void;
  toggleMute: () => void;

  handlePlayNext: (track: Track) => void;
  handleAddToQueue: (track: Track) => void;
  handleAddTracksToQueue: (tracks: Track[]) => void;
  handleStartRadio: (track: Track) => void;
  searchArtist: (artist: string, artistId?: string) => void;
  openContextMenu: (e: React.MouseEvent, track: Track, playlistId?: string) => void;
  closeContextMenu: () => void;

  pastTracks: Track[];
  upcomingTracks: Track[];

  mainScrollRef: React.RefObject<HTMLElement | null>;
  playlistScrollPosRef: React.MutableRefObject<number>;
  markPlaylistListened: (playlistId?: string) => void;
}

const PlayerContext = createContext<PlayerContextType | null>(null);

let globalOpenContextMenuHandler: ((e: React.MouseEvent, track: Track, playlistId?: string) => void) | null = null;
let globalPlayNextHandler: ((track: Track) => void) | null = null;

/**
 * Aciona o menu de contexto de faixa sem exigir subscrição ao PlayerContext,
 * preservando o isolamento de React.memo em componentes de linha (#85).
 */
export function triggerTrackContextMenu(e: React.MouseEvent, track: Track, playlistId?: string) {
  if (globalOpenContextMenuHandler) {
    globalOpenContextMenuHandler(e, track, playlistId);
  }
}

/**
 * Insere uma faixa para tocar a seguir na fila em 1 clique sem exigir subscrição ao PlayerContext.
 */
export function triggerPlayNext(track: Track) {
  if (globalPlayNextHandler) {
    globalPlayNextHandler(track);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("tetplayer:toast", {
          detail: { message: `Tocando a seguir: "${track.title}"` },
        })
      );
    }
  }
}

interface PlayerProviderProps {
  children: ReactNode;
  onMarkPlaylistListened?: (playlistId?: string) => void;
  onSearchArtist?: (artist: string) => void;
}

export function PlayerProvider({
  children,
  onMarkPlaylistListened,
  onSearchArtist,
}: PlayerProviderProps) {
  // Máquina de estados determinística para a fila de reprodução (Sugestão 1.5)
  const [queueState, dispatchQueue] = useReducer(
    playerReducer,
    undefined,
    createInitialQueueState
  );

  const {
    currentTrack,
    activeQueue,
    originalQueue,
    currentQueueIndex,
    isShuffle,
    repeatMode,
    isAutoplayRadio,
  } = queueState;

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Crossfade suave sincronizado com o SettingsService
  const [crossfadeSeconds, setCrossfadeSecondsState] = useState<number>(() => {
    return SettingsService.getSetting("crossfadeSeconds");
  });
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(() => {
    return SettingsService.getSetting("accentTheme");
  });

  // Estado do TetPlayer Mobile Hub & Rota de Saída de Áudio (Fase 0)
  const [outputRoute, setOutputRouteState] = useState<OutputRoute>("LOCAL_PC");
  const outputRouteRef = useRef<OutputRoute>(outputRoute);
  outputRouteRef.current = outputRoute;
  const [mobileHubInfo, setMobileHubInfo] = useState<MobileHubInfo | null>(null);
  const [isMobileHubModalOpen, setIsMobileHubModalOpen] = useState(false);

  const openMobileHubModal = useCallback(() => setIsMobileHubModalOpen(true), []);
  const closeMobileHubModal = useCallback(() => setIsMobileHubModalOpen(false), []);

  // Listener para sincronização reativa com o SettingsService
  useEffect(() => {
    return SettingsService.subscribe((settings, key) => {
      if (!key || key === "crossfadeSeconds") {
        setCrossfadeSecondsState(settings.crossfadeSeconds);
      }
      if (!key || key === "accentTheme") {
        setAccentTheme(settings.accentTheme);
      }
      if (!key || key === "isAutoplayRadio") {
        dispatchQueue({ type: "SET_AUTOPLAY_RADIO", payload: settings.isAutoplayRadio });
      }
    });
  }, []);

  const setCrossfadeSeconds = useCallback((secs: number) => {
    SettingsService.updateSetting("crossfadeSeconds", secs);
  }, []);

  // Modo Mini Player Flutuante (Sugestão 2.1)
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);
  const isMiniPlayerRef = useRef(isMiniPlayer);
  isMiniPlayerRef.current = isMiniPlayer;

  // Gaveta de reprodução & Abas
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [isDrawerClosing, setIsDrawerClosing] = useState(false);
  const closeDrawerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [nowPlayingTab, setNowPlayingTabState] = useState<NowPlayingTab>("lyrics");
  const [nowPlayingMediaMode, setNowPlayingMediaModeState] = useState<NowPlayingMediaMode>("music");
  const setNowPlayingMediaMode = useCallback((mode: NowPlayingMediaMode) => {
    setNowPlayingMediaModeState(mode);
  }, []);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showPastTracks, setShowPastTracks] = useState(true);

  const originalQueueRef = useRef<Track[]>(originalQueue);
  const activeQueueRef = useRef<Track[]>(activeQueue);
  const currentQueueIndexRef = useRef<number>(currentQueueIndex);
  const currentTrackRef = useRef<Track | null>(currentTrack);
  const repeatModeRef = useRef(repeatMode);
  const isShuffleRef = useRef(isShuffle);
  const isAutoplayRadioRef = useRef(isAutoplayRadio);

  originalQueueRef.current = originalQueue;
  activeQueueRef.current = activeQueue;
  currentQueueIndexRef.current = currentQueueIndex;
  currentTrackRef.current = currentTrack;
  repeatModeRef.current = repeatMode;
  isShuffleRef.current = isShuffle;
  isAutoplayRadioRef.current = isAutoplayRadio;

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const playlistScrollPosRef = useRef<number>(0);

  // Preservação do scroll da playlist / busca ao alternar gaveta de reprodução
  useLayoutEffect(() => {
    if (!isNowPlayingOpen && !showLyrics && mainScrollRef.current) {
      mainScrollRef.current.scrollTop = playlistScrollPosRef.current;
      const frameId = requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = playlistScrollPosRef.current;
        }
      });
      return () => cancelAnimationFrame(frameId);
    }
  }, [isNowPlayingOpen, showLyrics]);

  // Persistência pura das preferências da fila fora do reducer (StrictMode-safe)
  useEffect(() => {
    try {
      localStorage.setItem("tetplayer_shuffle", String(isShuffle));
    } catch {
      // ignore
    }
  }, [isShuffle]);

  useEffect(() => {
    try {
      localStorage.setItem("tetplayer_repeat", repeatMode);
    } catch {
      // ignore
    }
  }, [repeatMode]);

  useEffect(() => {
    try {
      localStorage.setItem("tetplayer_autoplay_radio", String(isAutoplayRadio));
    } catch {
      // ignore
    }
  }, [isAutoplayRadio]);

  useEffect(() => {
    return () => {
      if (closeDrawerTimeoutRef.current) {
        clearTimeout(closeDrawerTimeoutRef.current);
      }
    };
  }, []);

  // Hook central do reprodutor do YouTube (com suporte a delegação remota para o Mobile Hub)
  const {
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    loadingTrackId,
    loadAndPlayVideo,
    playPlayback,
    pausePlayback,
    stopPlayback,
    togglePlayPause: rawTogglePlayPause,
    seekTo,
    changeVolume,
    toggleMute,
    restartCurrentTrack,
    silenceLocalForRemote,
    applyRemoteProgress,
    getExactPlaybackTime,
    subscribePlaybackSync,
  } = useYouTubePlayer({
    crossfadeSeconds,
    outputRoute,
    onRemoteCommand: (cmd) => MobileHubService.sendRemoteCommand(cmd),
    onTrackEnded: () => handleNextTrack(false),
    onTrackError: (msg) => setErrorMessage(msg),
  });

  const isPlayingStateRef = useRef(isPlaying);
  isPlayingStateRef.current = isPlaying;

  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;

  // Controle de reprodução iniciada para restauração de sessão (Item 4.3)
  const hasStartedPlaybackRef = useRef(false);

  const handlePlay = useCallback(() => {
    if (!currentTrackRef.current) return;
    if (!hasStartedPlaybackRef.current) {
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(currentTrackRef.current.id, currentTimeRef.current, true);
      return;
    }
    playPlayback();
  }, [playPlayback, loadAndPlayVideo]);

  const handlePause = useCallback(() => {
    if (!currentTrackRef.current || !hasStartedPlaybackRef.current) return;
    pausePlayback();
  }, [pausePlayback]);

  const handleTogglePlayPause = useCallback(() => {
    if (!currentTrackRef.current) return;
    if (!hasStartedPlaybackRef.current) {
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(currentTrackRef.current.id, currentTimeRef.current, true);
      return;
    }
    rawTogglePlayPause();
  }, [rawTogglePlayPause, loadAndPlayVideo]);

  // Persistência leve apenas do tempo (evita serializar duas filas inteiras a cada 4s)
  const saveTimeOnly = useCallback(() => {
    if (!currentTrackRef.current) return;
    try {
      localStorage.setItem(
        PLAYER_TIME_STORAGE_KEY,
        JSON.stringify({
          currentTime: Math.floor(currentTimeRef.current),
          duration: Math.floor(durationRef.current),
        })
      );
    } catch {
      // ignore
    }
  }, []);

  // Persistência e Restauração de Sessão (Item 4.3)
  const saveSession = useCallback(() => {
    if (!currentTrackRef.current) return;
    try {
      const sessionData: StoredSessionData = {
        currentTrack: currentTrackRef.current,
        activeQueue: activeQueueRef.current,
        originalQueue: originalQueueRef.current,
        currentQueueIndex: currentQueueIndexRef.current,
        currentTime: Math.floor(currentTimeRef.current),
        duration: Math.floor(durationRef.current),
        isShuffle: isShuffleRef.current,
        repeatMode: repeatModeRef.current,
        isAutoplayRadio: isAutoplayRadioRef.current,
        timestamp: Date.now(),
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
      localStorage.setItem(
        PLAYER_TIME_STORAGE_KEY,
        JSON.stringify({
          currentTime: sessionData.currentTime,
          duration: sessionData.duration,
        })
      );
    } catch {
      // ignore
    }
  }, []);

  const saveSessionTimeoutRef = useRef<number | null>(null);

  const debouncedSaveSession = useCallback(() => {
    if (saveSessionTimeoutRef.current !== null) {
      window.clearTimeout(saveSessionTimeoutRef.current);
    }
    saveSessionTimeoutRef.current = window.setTimeout(() => {
      saveSessionTimeoutRef.current = null;
      saveSession();
    }, 1000);
  }, [saveSession]);

  useEffect(() => {
    debouncedSaveSession();
    return () => {
      if (saveSessionTimeoutRef.current !== null) {
        window.clearTimeout(saveSessionTimeoutRef.current);
      }
    };
  }, [currentTrack, activeQueue, currentQueueIndex, isShuffle, repeatMode, isAutoplayRadio, debouncedSaveSession]);

  useEffect(() => {
    if (!isPlaying) {
      saveTimeOnly();
      return;
    }
    const timer = window.setInterval(saveTimeOnly, 4000);
    return () => window.clearInterval(timer);
  }, [isPlaying, saveTimeOnly]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      saveSession();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveSession]);

  // Amostragem inteligente de cores da capa via Web Worker
  useAuroraColor(currentTrack);

  // Alternar Mini Player com controle de janela nativo (Sugestão 2.1)
  function toggleMiniPlayer() {
    const next = !isMiniPlayerRef.current;
    isMiniPlayerRef.current = next;
    setIsMiniPlayer(next);
    invoke("set_mini_player_mode", { enabled: next }).catch(console.error);
  }

  // Alternar Autoplay Infinito / Rádio Contínua (Sugestão 2.6)
  function toggleAutoplayRadio() {
    const next = !isAutoplayRadio;
    dispatchQueue({ type: "TOGGLE_AUTOPLAY_RADIO" });
    SettingsService.updateSetting("isAutoplayRadio", next);
  }

  // Alternar rota de saída entre PC local e Celular conectado (Fase 0 Mobile Hub)
  const setOutputRoute = useCallback(
    (nextRoute: OutputRoute) => {
      const prevRoute = outputRouteRef.current;
      if (prevRoute === nextRoute) return;
      outputRouteRef.current = nextRoute;
      setOutputRouteState(nextRoute);

      const track = currentTrackRef.current;
      if (nextRoute === "MOBILE_PHONE") {
        silenceLocalForRemote(track?.id ?? null);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("tetplayer:toast", {
              detail: { message: "Áudio redirecionado para o TetPlayer Mobile." },
            })
          );
        }
      } else {
        MobileHubService.sendRemoteCommand({ action: "STOP" });
        if (track && isPlayingStateRef.current) {
          hasStartedPlaybackRef.current = true;
          loadAndPlayVideo(track.id, currentTimeRef.current, true);
        } else {
          hasStartedPlaybackRef.current = false;
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("tetplayer:toast", {
              detail: { message: "Áudio retornado para este PC." },
            })
          );
        }
      }
    },
    [silenceLocalForRemote, loadAndPlayVideo]
  );

  const trayHandlersRef = useRef({
    togglePlayPause: handleTogglePlayPause,
    pausePlayback: handlePause,
    handleNextTrack,
    handlePrevTrack,
    toggleMiniPlayer,
  });
  trayHandlersRef.current = {
    togglePlayPause: handleTogglePlayPause,
    pausePlayback: handlePause,
    handleNextTrack,
    handlePrevTrack,
    toggleMiniPlayer,
  };

  // Escuta de Ações do System Tray e Teclas Globais de Mídia (Sugestão 2.2 & #82)
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    listen<string>("tray-action", (event) => {
      switch (event.payload) {
        case "toggle-play":
          trayHandlersRef.current.togglePlayPause();
          break;
        case "pause":
          trayHandlersRef.current.pausePlayback();
          break;
        case "next-track":
          trayHandlersRef.current.handleNextTrack();
          break;
        case "prev-track":
          trayHandlersRef.current.handlePrevTrack();
          break;
        case "toggle-mini-player":
          trayHandlersRef.current.toggleMiniPlayer();
          break;
      }
    })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((err) => {
        console.warn("Erro ao registrar listener do System Tray:", err);
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  function markPlaylistListened(playlistId?: string) {
    if (onMarkPlaylistListened && playlistId) {
      onMarkPlaylistListened(playlistId);
    }
  }

  function openNowPlaying(tab: NowPlayingTab) {
    if (closeDrawerTimeoutRef.current) {
      clearTimeout(closeDrawerTimeoutRef.current);
      closeDrawerTimeoutRef.current = null;
    }
    setIsDrawerClosing(false);
    if (mainScrollRef.current) {
      playlistScrollPosRef.current = mainScrollRef.current.scrollTop;
    }
    setNowPlayingTabState(tab);
    setIsNowPlayingOpen(true);
    setShowLyrics(tab === "lyrics");
  }

  function setNowPlayingTab(tab: NowPlayingTab) {
    setNowPlayingTabState(tab);
    setShowLyrics(tab === "lyrics");
  }

  function closeNowPlaying() {
    if (!isNowPlayingOpen && !showLyrics) return;
    setIsDrawerClosing(true);
    if (closeDrawerTimeoutRef.current) {
      clearTimeout(closeDrawerTimeoutRef.current);
    }
    closeDrawerTimeoutRef.current = setTimeout(() => {
      setIsNowPlayingOpen(false);
      setShowLyrics(false);
      setIsDrawerClosing(false);
      closeDrawerTimeoutRef.current = null;
    }, 200);
  }

  function toggleNowPlaying() {
    if (isNowPlayingOpen || showLyrics) {
      closeNowPlaying();
    } else {
      openNowPlaying(nowPlayingTab);
    }
  }

  function toggleShowLyrics() {
    if ((isNowPlayingOpen || showLyrics) && nowPlayingTab === "lyrics") {
      closeNowPlaying();
    } else {
      openNowPlaying("lyrics");
    }
  }

  function toggleShowQueue() {
    if ((isNowPlayingOpen || showLyrics) && nowPlayingTab === "queue") {
      closeNowPlaying();
    } else {
      openNowPlaying("queue");
    }
  }

  // Pipeline de pré-carregamento inteligente da próxima faixa e controle de concorrência da rádio
  const prefetchedTrackIdRef = useRef<string | null>(null);
  const isFetchingRadioRef = useRef(false);
  const fetchedRadioForTrackIdRef = useRef<string | null>(null);
  const radioRequestIdRef = useRef(0);

  // Registrar reprodução no SQLite para o Resumo Musical (#81)
  function recordTrackPlayed(track: Track) {
    invoke("record_track_played", { track }).catch((err) => {
      console.warn("Erro ao registrar reprodução no SQLite:", err);
    });
  }

  // Reproduzir faixa com fila e registrar no SQLite (Sugestão 4.4)
  function playTrackWithQueue(
    track: Track,
    queue: Track[],
    index: number,
    playlistId?: string
  ) {
    if (!NetworkService.isOnline() && !DownloadsService.isDownloaded(track.id)) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("tetplayer:toast", {
            detail: {
              message: "Faixa indisponível offline: Baixe a música para ouvir sem conexão.",
            },
          })
        );
      }
      return;
    }

    setErrorMessage(null);

    markPlaylistListened(playlistId);

    // Registrar no SQLite para o Resumo Musical
    recordTrackPlayed(track);

    radioRequestIdRef.current += 1;

    const enqueueMode = SettingsService.getSetting("playlistEnqueueMode");
    if (enqueueMode === "append" && activeQueueRef.current.length > 0) {
      const existingQueue = activeQueueRef.current;
      const existingIds = new Set(existingQueue.map((e) => e.id));
      const filteredNew = queue.filter((t) => !existingIds.has(t.id));
      const combined = [...existingQueue, ...filteredNew];
      const targetIndex = combined.findIndex((t) => t.id === track.id);
      const preservedOriginalQueue = [...originalQueueRef.current, ...filteredNew];
      dispatchQueue({
        type: "PLAY_TRACK_WITH_QUEUE",
        payload: {
          track,
          queue: combined,
          index: targetIndex >= 0 ? targetIndex : index,
          preserveExistingCount: existingQueue.length,
          preservedOriginalQueue,
        },
      });
    } else {
      dispatchQueue({
        type: "PLAY_TRACK_WITH_QUEUE",
        payload: { track, queue, index },
      });
    }

    hasStartedPlaybackRef.current = true;
    loadAndPlayVideo(track.id, 0, true);
  }

  function toggleShuffle() {
    dispatchQueue({ type: "TOGGLE_SHUFFLE" });
  }

  function cycleRepeatMode() {
    dispatchQueue({ type: "CYCLE_REPEAT_MODE" });
  }

  const cycleCrossfade = useCallback(() => {
    const current = SettingsService.getSetting("crossfadeSeconds") ?? 0;
    // Ciclo ordenado e determinístico: Off (0s) -> 2s -> 3s -> 5s -> 8s -> 12s -> Off (0s)
    const PRESETS = [0, 2, 3, 5, 8, 12];
    const currentIndex = PRESETS.indexOf(current);
    const next =
      currentIndex >= 0 && currentIndex < PRESETS.length - 1
        ? PRESETS[currentIndex + 1]
        : PRESETS[0];

    SettingsService.updateSetting("crossfadeSeconds", next);
  }, []);

  function handlePlayFromQueue(idx: number) {
    const queue = activeQueueRef.current;
    if (idx >= 0 && idx < queue.length) {
      const track = queue[idx];
      if (!NetworkService.isOnline() && !DownloadsService.isDownloaded(track.id)) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("tetplayer:toast", {
              detail: {
                message: "Faixa indisponível offline: Baixe a música para ouvir sem conexão.",
              },
            })
          );
        }
        return;
      }
      recordTrackPlayed(track);
      dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: idx } });
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(track.id, 0, true);
    }
  }

  function handleRemoveFromQueue(idx: number, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    const queue = activeQueueRef.current;
    const currentIdx = currentQueueIndexRef.current;
    dispatchQueue({ type: "REMOVE_FROM_QUEUE", payload: { index: idx } });

    if (idx === currentIdx) {
      if (queue.length <= 1) {
        // Fila ficou vazia: encerra reprodução para evitar áudio fantasma
        radioRequestIdRef.current += 1;
        hasStartedPlaybackRef.current = false;
        stopPlayback();
      } else {
        const remaining = queue.filter((_, i) => i !== idx);
        const nextIdx = Math.min(currentIdx, remaining.length - 1);
        const nextTrack = remaining[nextIdx];
        if (nextTrack) {
          radioRequestIdRef.current += 1;
          recordTrackPlayed(nextTrack);
          hasStartedPlaybackRef.current = true;
          loadAndPlayVideo(nextTrack.id, 0, true);
        }
      }
    }
  }

  function handleClearUpcomingQueue() {
    dispatchQueue({ type: "CLEAR_UPCOMING_QUEUE" });
  }

  const handleReorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    dispatchQueue({ type: "REORDER_QUEUE", payload: { fromIndex, toIndex } });
  }, []);

  // Avançar faixa com suporte a Autoplay Infinito & Rádio Contínua (Sugestão 2.6)
  function handleNextTrack(isManual = true) {
    const queue = activeQueueRef.current;
    const currentIndex = currentQueueIndexRef.current;
    const repeat = repeatModeRef.current;

    if (queue.length === 0 || currentIndex === -1) return;

    if (repeat === "one") {
      if (queue[currentIndex]) {
        recordTrackPlayed(queue[currentIndex]);
      }
      hasStartedPlaybackRef.current = true;
      restartCurrentTrack();
      return;
    }

    const isOffline = !NetworkService.isOnline();

    if (isOffline) {
      // No modo offline, avança automaticamente para a próxima faixa baixada disponível na fila
      for (let i = currentIndex + 1; i < queue.length; i++) {
        if (DownloadsService.isDownloaded(queue[i]?.id)) {
          const nextTrack = queue[i];
          radioRequestIdRef.current += 1;
          recordTrackPlayed(nextTrack);
          dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: i } });
          hasStartedPlaybackRef.current = true;
          loadAndPlayVideo(nextTrack.id, 0, isManual);
          return;
        }
      }
      if (repeat === "all" && queue.length > 0) {
        for (let i = 0; i <= currentIndex; i++) {
          if (DownloadsService.isDownloaded(queue[i]?.id)) {
            const wrapTrack = queue[i];
            radioRequestIdRef.current += 1;
            recordTrackPlayed(wrapTrack);
            dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: i } });
            hasStartedPlaybackRef.current = true;
            loadAndPlayVideo(wrapTrack.id, 0, isManual);
            return;
          }
        }
      }
      return;
    }

    const nextIndex = currentIndex + 1;
    if (nextIndex < queue.length) {
      const nextTrack = queue[nextIndex];
      radioRequestIdRef.current += 1;
      recordTrackPlayed(nextTrack);
      dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: nextIndex } });
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(nextTrack.id, 0, isManual);
    } else if (repeat === "all" && queue.length > 0) {
      const firstTrack = queue[0];
      radioRequestIdRef.current += 1;
      recordTrackPlayed(firstTrack);
      dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: 0 } });
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(firstTrack.id, 0, isManual);
    } else if (isAutoplayRadioRef.current && currentTrackRef.current) {
      // Autoplay Infinito: busca recomendações da rádio do YouTube Music
      const lastTrack = currentTrackRef.current;
      if (isFetchingRadioRef.current || fetchedRadioForTrackIdRef.current === lastTrack.id) return;
      const reqId = ++radioRequestIdRef.current;
      isFetchingRadioRef.current = true;
      fetchedRadioForTrackIdRef.current = lastTrack.id;
      invoke<Track[]>("get_radio_tracks", { videoId: lastTrack.id })
        .then((radioTracks) => {
          if (
            reqId !== radioRequestIdRef.current ||
            currentTrackRef.current?.id !== lastTrack.id
          ) {
            return;
          }
          if (radioTracks && radioTracks.length > 0) {
            const existingIds = new Set(activeQueueRef.current.map((t) => t.id));
            const uniqueNew = radioTracks.filter((t) => !existingIds.has(t.id));
            if (uniqueNew.length === 0) return;
            const nextIdx = activeQueueRef.current.length;
            const firstNew = uniqueNew[0];
            recordTrackPlayed(firstNew);
            dispatchQueue({
              type: "APPEND_RADIO_TRACKS",
              payload: { tracks: uniqueNew },
            });
            dispatchQueue({
              type: "PLAY_FROM_QUEUE",
              payload: { index: nextIdx },
            });
            hasStartedPlaybackRef.current = true;
            loadAndPlayVideo(firstNew.id, 0, isManual);
          }
        })
        .catch((err) => {
          console.warn("Falha ao buscar rádio automática:", err);
        })
        .finally(() => {
          isFetchingRadioRef.current = false;
        });
    }
  }

  function handlePrevTrack() {
    const queue = activeQueueRef.current;
    const currentIndex = currentQueueIndexRef.current;
    const repeat = repeatModeRef.current;

    if (queue.length === 0 || currentIndex === -1) return;

    if (currentTimeRef.current > 3) {
      hasStartedPlaybackRef.current = true;
      restartCurrentTrack();
      return;
    }

    if (!NetworkService.isOnline()) {
      for (let i = currentIndex - 1; i >= 0; i--) {
        if (DownloadsService.isDownloaded(queue[i]?.id)) {
          const prevTrack = queue[i];
          radioRequestIdRef.current += 1;
          recordTrackPlayed(prevTrack);
          dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: i } });
          hasStartedPlaybackRef.current = true;
          loadAndPlayVideo(prevTrack.id, 0, true);
          return;
        }
      }
      if (repeat === "all" && queue.length > 0) {
        for (let i = queue.length - 1; i >= currentIndex; i--) {
          if (DownloadsService.isDownloaded(queue[i]?.id)) {
            const lastTrack = queue[i];
            radioRequestIdRef.current += 1;
            recordTrackPlayed(lastTrack);
            dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: i } });
            hasStartedPlaybackRef.current = true;
            loadAndPlayVideo(lastTrack.id, 0, true);
            return;
          }
        }
      }
      return;
    }

    const prevIndex = currentIndex - 1;
    if (prevIndex >= 0) {
      const prevTrack = queue[prevIndex];
      radioRequestIdRef.current += 1;
      recordTrackPlayed(prevTrack);
      dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: prevIndex } });
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(prevTrack.id, 0, true);
    } else if (repeat === "all" && queue.length > 0) {
      const lastIndex = queue.length - 1;
      const lastTrack = queue[lastIndex];
      radioRequestIdRef.current += 1;
      recordTrackPlayed(lastTrack);
      dispatchQueue({ type: "PLAY_FROM_QUEUE", payload: { index: lastIndex } });
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(lastTrack.id, 0, true);
    }
  }

  // Ações do Menu de Contexto (Sugestão 2.2)
  const handlePlayNext = useCallback(
    (track: Track) => {
      const wasEmpty = activeQueueRef.current.length === 0;
      dispatchQueue({ type: "INSERT_NEXT", payload: { track } });
      if (wasEmpty && track?.id) {
        recordTrackPlayed(track);
        hasStartedPlaybackRef.current = true;
        loadAndPlayVideo(track.id, 0, true);
      }
    },
    [loadAndPlayVideo]
  );

  useEffect(() => {
    globalPlayNextHandler = handlePlayNext;
    return () => {
      if (globalPlayNextHandler === handlePlayNext) {
        globalPlayNextHandler = null;
      }
    };
  }, [handlePlayNext]);

  function handleAddToQueue(track: Track) {
    const wasEmpty = activeQueueRef.current.length === 0;
    dispatchQueue({ type: "ADD_TO_END", payload: { track } });
    if (wasEmpty && track?.id) {
      recordTrackPlayed(track);
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(track.id, 0, true);
    }
  }

  function handleAddTracksToQueue(tracks: Track[]) {
    const wasEmpty = activeQueueRef.current.length === 0;
    dispatchQueue({ type: "ADD_TRACKS_TO_END", payload: { tracks } });
    if (wasEmpty && tracks.length > 0 && tracks[0]?.id) {
      recordTrackPlayed(tracks[0]);
      hasStartedPlaybackRef.current = true;
      loadAndPlayVideo(tracks[0].id, 0, true);
    }
  }

  function handleStartRadio(track: Track) {
    if (!NetworkService.isOnline()) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("tetplayer:toast", {
            detail: {
              message: "Modo Offline: Rádio automática indisponível sem conexão.",
            },
          })
        );
      }
      return;
    }
    playTrackWithQueue(track, [track], 0);
    const reqId = ++radioRequestIdRef.current;
    invoke<Track[]>("get_radio_tracks", { videoId: track.id })
      .then((radioTracks) => {
        if (
          reqId !== radioRequestIdRef.current ||
          currentTrackRef.current?.id !== track.id
        ) {
          return;
        }
        if (radioTracks && radioTracks.length > 0) {
          dispatchQueue({
            type: "APPEND_RADIO_TRACKS",
            payload: { tracks: radioTracks },
          });
        }
      })
      .catch((err) => {
        console.warn("Falha ao iniciar rádio a partir da música:", err);
      });
  }

  function searchArtist(artist: string, artistId?: string) {
    if (onSearchArtist && artist) {
      onSearchArtist(artist);
    }
    window.dispatchEvent(
      new CustomEvent("tetplayer:search-artist", {
        detail: { query: artist, artistId },
      })
    );
  }

  // Estado e gatilhos do Menu de Contexto Flutuante (Sugestão 2.2)
  const [contextMenuTrack, setContextMenuTrack] = useState<Track | null>(null);
  const [contextMenuPosition, setContextMenuPosition] = useState<ContextMenuPosition | null>(null);
  const [contextMenuPlaylistId, setContextMenuPlaylistId] = useState<string | null>(null);

  const openContextMenu = React.useCallback((e: React.MouseEvent, track: Track, playlistId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenuTrack(track);
    setContextMenuPosition({ x: e.clientX, y: e.clientY });
    setContextMenuPlaylistId(playlistId || null);
  }, []);

  useEffect(() => {
    globalOpenContextMenuHandler = openContextMenu;
    return () => {
      if (globalOpenContextMenuHandler === openContextMenu) {
        globalOpenContextMenuHandler = null;
      }
    };
  }, [openContextMenu]);

  const closeContextMenu = React.useCallback(() => {
    setContextMenuTrack(null);
    setContextMenuPosition(null);
    setContextMenuPlaylistId(null);
  }, []);

  function handleVolumeChange(e: React.ChangeEvent<HTMLInputElement>) {
    changeVolume(parseFloat(e.target.value));
  }

  // Segmentação memoizada da fila ativa
  const pastTracks = useMemo(() => {
    if (currentQueueIndex <= 0) return [];
    return activeQueue.slice(0, currentQueueIndex);
  }, [activeQueue, currentQueueIndex]);

  const upcomingTracks = useMemo(() => {
    if (currentQueueIndex === -1 || currentQueueIndex >= activeQueue.length - 1) return [];
    return activeQueue.slice(currentQueueIndex + 1);
  }, [activeQueue, currentQueueIndex]);

  // SMTC Windows Media Session (Otimizado — play/pause explícitos)
  useMediaSession({
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    onPlay: handlePlay,
    onPause: handlePause,
    onNext: () => handleNextTrack(),
    onPrev: () => handlePrevTrack(),
    onSeekTo: (sec) => seekTo(sec),
  });

  // Atalhos Globais de Teclado
  useKeyboardShortcuts({
    togglePlayPause: handleTogglePlayPause,
    handleNextTrack,
    handlePrevTrack,
    seekTo,
    currentTime,
    changeVolume,
    volume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleMiniPlayer,
    isNowPlayingOpen,
    nowPlayingTab,
    toggleNowPlaying,
    openNowPlaying,
    closeNowPlaying,
  });

  useEffect(() => {
    prefetchedTrackIdRef.current = null;
    isFetchingRadioRef.current = false;
    fetchedRadioForTrackIdRef.current = null;
  }, [currentTrack?.id]);

  // ============================================================================
  // Sincronização Bidirecional com o TetPlayer Mobile Hub (Fase 0)
  // ============================================================================
  const lastSyncedMobileTrackKeyRef = useRef<string>("");
  const mobileHandlersRef = useRef({
    handlePlay,
    handlePause,
    handleTogglePlayPause,
    handleNextTrack,
    handlePrevTrack,
    handlePlayFromQueue,
    seekTo,
    changeVolume,
    toggleShuffle,
    cycleRepeatMode,
    setOutputRoute,
    applyRemoteProgress,
  });
  mobileHandlersRef.current = {
    handlePlay,
    handlePause,
    handleTogglePlayPause,
    handleNextTrack,
    handlePrevTrack,
    handlePlayFromQueue,
    seekTo,
    changeVolume,
    toggleShuffle,
    cycleRepeatMode,
    setOutputRoute,
    applyRemoteProgress,
  };

  useEffect(() => {
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
      return;
    }
    let cancelled = false;
    let unlistenClients: (() => void) | undefined;
    let unlistenEvents: (() => void) | undefined;

    MobileHubService.getHubInfo()
      .then((info) => {
        if (!cancelled && info) setMobileHubInfo(info);
      })
      .catch(() => {});

    listen<MobileHubInfo>("mobile-hub-clients-changed", (event) => {
      if (!cancelled) {
        setMobileHubInfo(event.payload);
      }
    })
      .then((fn) => {
        if (cancelled) fn();
        else unlistenClients = fn;
      })
      .catch(() => {});

    listen<MobileIncomingEvent>("mobile-hub-event", (event) => {
      if (cancelled) return;
      const data = event.payload;
      const h = mobileHandlersRef.current;

      switch (data.eventType) {
        case "PLAYBACK_COMMAND": {
          switch (data.action) {
            case "PLAY":
              h.handlePlay();
              break;
            case "PAUSE":
              h.handlePause();
              break;
            case "TOGGLE":
              h.handleTogglePlayPause();
              break;
            case "NEXT":
              h.handleNextTrack(true);
              break;
            case "PREVIOUS":
              h.handlePrevTrack();
              break;
            case "SEEK":
              if (typeof data.positionMs === "number") {
                h.seekTo(data.positionMs / 1000);
              }
              break;
            case "SET_VOLUME":
              if (typeof data.volume === "number") {
                h.changeVolume(data.volume > 1 ? data.volume / 100 : data.volume);
              }
              break;
            case "SELECT_QUEUE_INDEX":
              if (typeof data.queueIndex === "number") {
                h.handlePlayFromQueue(data.queueIndex);
              }
              break;
            case "TOGGLE_SHUFFLE":
              h.toggleShuffle();
              break;
            case "CYCLE_REPEAT":
              h.cycleRepeatMode();
              break;
          }
          break;
        }
        case "OUTPUT_ROUTE": {
          h.setOutputRoute(data.route);
          break;
        }
        case "MOBILE_PROGRESS": {
          const durSec =
            data.durationMs > 0
              ? data.durationMs / 1000
              : currentTrackRef.current?.duration_seconds ?? 0;
          h.applyRemoteProgress(
            data.videoId,
            data.positionMs / 1000,
            durSec,
            data.isPlaying
          );
          break;
        }
        case "MOBILE_TRACK_ENDED": {
          if (
            outputRouteRef.current === "MOBILE_PHONE" &&
            currentTrackRef.current?.id === data.videoId
          ) {
            h.handleNextTrack(false);
          }
          break;
        }
        case "MOBILE_STREAM_ERROR": {
          if (outputRouteRef.current === "MOBILE_PHONE") {
            setErrorMessage(data.message || "Falha ao reproduzir faixa no celular.");
          }
          break;
        }
        case "ALL_CLIENTS_DISCONNECTED": {
          outputRouteRef.current = "LOCAL_PC";
          setOutputRouteState("LOCAL_PC");
          h.handlePause();
          window.dispatchEvent(
            new CustomEvent("tetplayer:toast", {
              detail: { message: "Celular desconectado — reprodução pausada." },
            })
          );
          break;
        }
      }
    })
      .then((fn) => {
        if (cancelled) fn();
        else unlistenEvents = fn;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unlistenClients?.();
      unlistenEvents?.();
    };
  }, []);

  // Publica snapshot autoritativo sempre que faixa, fila, rota, tema ou status mudarem
  useEffect(() => {
    const trackKey = `${outputRoute}:${currentTrack?.id ?? "none"}`;
    const shouldTriggerPlay =
      outputRoute === "MOBILE_PHONE" &&
      Boolean(currentTrack?.id) &&
      lastSyncedMobileTrackKeyRef.current !== trackKey;
    lastSyncedMobileTrackKeyRef.current = trackKey;

    const effectiveDurSec =
      durationRef.current > 0
        ? durationRef.current
        : currentTrack?.duration_seconds ?? 0;

    MobileHubService.syncState({
      track: currentTrack,
      queue: activeQueue,
      currentQueueIndex,
      isPlaying,
      positionMs: Math.max(0, Math.round(currentTimeRef.current * 1000)),
      durationMs: Math.max(0, Math.round(effectiveDurSec * 1000)),
      volume,
      isMuted,
      isShuffle,
      repeatMode,
      accentTheme,
      outputRoute,
      triggerPlayTrack: shouldTriggerPlay,
    });
  }, [
    currentTrack,
    activeQueue,
    currentQueueIndex,
    isPlaying,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    accentTheme,
    outputRoute,
    mobileHubInfo?.connectedClients.length,
  ]);

  // Mantém o scrubber do controle remoto sincronizado quando o áudio está no PC
  useEffect(() => {
    const connectedCount = mobileHubInfo?.connectedClients.length ?? 0;
    if (connectedCount === 0 || outputRoute !== "LOCAL_PC" || !isPlaying) {
      return;
    }
    const timer = window.setInterval(() => {
      const effectiveDurSec =
        durationRef.current > 0
          ? durationRef.current
          : currentTrackRef.current?.duration_seconds ?? 0;
      MobileHubService.syncState({
        track: currentTrackRef.current,
        queue: activeQueueRef.current,
        currentQueueIndex: currentQueueIndexRef.current,
        isPlaying: isPlayingStateRef.current,
        positionMs: Math.max(0, Math.round(currentTimeRef.current * 1000)),
        durationMs: Math.max(0, Math.round(effectiveDurSec * 1000)),
        volume,
        isMuted,
        isShuffle: isShuffleRef.current,
        repeatMode: repeatModeRef.current,
        accentTheme,
        outputRoute: "LOCAL_PC",
        triggerPlayTrack: false,
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [mobileHubInfo?.connectedClients.length, outputRoute, isPlaying, volume, isMuted, accentTheme]);

  // 1. Pré-carregamento IMEDIATO da próxima faixa assim que a fila ou a faixa muda (latência zero no pulo manual)
  useEffect(() => {
    if (!NetworkService.isOnline()) return;
    const nextTrack = upcomingTracks[0];
    const secondNextTrack = upcomingTracks[1];
    if (nextTrack?.id && prefetchedTrackIdRef.current !== nextTrack.id) {
      prefetchedTrackIdRef.current = nextTrack.id;
      prefetchStreamInfo(nextTrack.id);
      if (secondNextTrack?.id) {
        prefetchStreamInfo(secondNextTrack.id);
      }
      prefetchTrackLyrics(nextTrack).catch(() => {});
      prefetchArtworkColors(nextTrack);
    }
  }, [currentTrack?.id, upcomingTracks]);

  // 2. Antecipação de rádio contínua quando a faixa atual estiver perto do fim (inclusive na última faixa)
  useEffect(() => {
    if (!NetworkService.isOnline()) return;
    if (!duration || duration <= 15 || currentTime <= 10) return;
    const nextTrack = upcomingTracks[0];
    const seedTrack = nextTrack ?? currentTrackRef.current;

    // Se rádio contínua estiver ativa e a fila estiver no fim, antecipa a busca
    if (currentTime / duration >= 0.88 || duration - currentTime <= 20) {
      if (
        isAutoplayRadioRef.current &&
        currentTrackRef.current &&
        upcomingTracks.length <= 1 &&
        seedTrack?.id &&
        !isFetchingRadioRef.current &&
        fetchedRadioForTrackIdRef.current !== seedTrack.id
      ) {
        const expectedCurrentId = currentTrackRef.current.id;
        const reqId = ++radioRequestIdRef.current;
        isFetchingRadioRef.current = true;
        fetchedRadioForTrackIdRef.current = seedTrack.id;
        invoke<Track[]>("get_radio_tracks", { videoId: seedTrack.id })
          .then((radioTracks) => {
            if (
              reqId !== radioRequestIdRef.current ||
              currentTrackRef.current?.id !== expectedCurrentId
            ) {
              return;
            }
            if (radioTracks && radioTracks.length > 0) {
              dispatchQueue({
                type: "APPEND_RADIO_TRACKS",
                payload: { tracks: radioTracks },
              });
            }
          })
          .catch(() => { })
          .finally(() => {
            isFetchingRadioRef.current = false;
          });
      }
    }
  }, [currentTime, duration, upcomingTracks]);

  const contextValue = useMemo<PlayerContextType>(
    () => ({
      currentTrack,
      activeQueue,
      currentQueueIndex,
      isPlaying,
      get currentTime() {
        return currentTimeRef.current;
      },
      get duration() {
        return durationRef.current;
      },
      volume,
      isMuted,
      loadingTrackId,
      errorMessage,
      setErrorMessage,
      isShuffle,
      repeatMode,
      crossfadeSeconds,
      setCrossfadeSeconds,
      toggleShuffle,
      cycleRepeatMode,
      cycleCrossfade,
      isAutoplayRadio,
      toggleAutoplayRadio,
      isMiniPlayer,
      toggleMiniPlayer,
      outputRoute,
      setOutputRoute,
      mobileHubInfo,
      isMobileHubModalOpen,
      openMobileHubModal,
      closeMobileHubModal,
      isNowPlayingOpen,
      isDrawerClosing,
      nowPlayingTab,
      nowPlayingMediaMode,
      setNowPlayingMediaMode,
      getExactPlaybackTime,
      subscribePlaybackSync,
      showLyrics,
      showPastTracks,
      setShowPastTracks,
      toggleNowPlaying,
      openNowPlaying,
      closeNowPlaying,
      setNowPlayingTab,
      toggleShowLyrics,
      toggleShowQueue,
      playTrackWithQueue,
      handlePlayFromQueue,
      handleRemoveFromQueue,
      handleClearUpcomingQueue,
      handleReorderQueue,
      handleNextTrack,
      handlePrevTrack,
      togglePlayPause: handleTogglePlayPause,
      handleSeekTo: seekTo,
      handleVolumeChange,
      setVolume: changeVolume,
      toggleMute,
      handlePlayNext,
      handleAddToQueue,
      handleAddTracksToQueue,
      handleStartRadio,
      searchArtist,
      openContextMenu,
      closeContextMenu,
      pastTracks,
      upcomingTracks,
      mainScrollRef,
      playlistScrollPosRef,
      markPlaylistListened,
    }),
    [
      currentTrack,
      activeQueue,
      currentQueueIndex,
      isPlaying,
      // Desacoplado do currentTime/duration: PlayerContext não re-renderiza consumidores a cada 80ms!
      volume,
      isMuted,
      loadingTrackId,
      errorMessage,
      isShuffle,
      repeatMode,
      crossfadeSeconds,
      isAutoplayRadio,
      isMiniPlayer,
      outputRoute,
      setOutputRoute,
      mobileHubInfo,
      isMobileHubModalOpen,
      openMobileHubModal,
      closeMobileHubModal,
      isNowPlayingOpen,
      isDrawerClosing,
      nowPlayingTab,
      nowPlayingMediaMode,
      setNowPlayingMediaMode,
      getExactPlaybackTime,
      subscribePlaybackSync,
      showLyrics,
      showPastTracks,
      pastTracks,
      upcomingTracks,
      seekTo,
      handleTogglePlayPause,
      handleReorderQueue,
      openContextMenu,
      closeContextMenu,
    ]
  );

  return (
    <PlayerContext.Provider value={contextValue}>
      <PlaybackProgressProvider currentTime={currentTime} duration={duration}>
        {/* Hidden YouTube Iframe Player mantido PERMANENTEMENTE no DOM raiz com pipeline ativo para evitar background throttling */}
        <div
          className="fixed bottom-0 right-0 pointer-events-none opacity-[0.001] w-48 h-48 -z-50 overflow-hidden"
          aria-hidden="true"
        >
          <div id="yt-player-frame" />
        </div>
        {children}

        {/* Menu de Contexto Flutuante com Backdrop & Posicionamento Inteligente (Sugestão 2.2) */}
        <TrackContextMenu
          track={contextMenuTrack}
          position={contextMenuPosition}
          contextPlaylistId={contextMenuPlaylistId}
          onClose={closeContextMenu}
        />

        {/* Modal de Pareamento e Roteamento de Áudio do TetPlayer Mobile Hub (Fase 0) */}
        <MobileHubModal
          isOpen={isMobileHubModalOpen}
          onClose={closeMobileHubModal}
          hubInfo={mobileHubInfo}
          outputRoute={outputRoute}
          onSelectOutputRoute={setOutputRoute}
          onHubInfoUpdated={setMobileHubInfo}
        />
      </PlaybackProgressProvider>
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error("usePlayer deve ser usado dentro de um PlayerProvider");
  }
  return context;
}

export { usePlaybackProgress } from "./PlaybackProgressContext";
