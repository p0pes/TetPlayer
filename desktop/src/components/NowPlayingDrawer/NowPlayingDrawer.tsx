import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ListMusic,
  Maximize2,
  Mic2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Sliders,
  X,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { usePlayer } from "../../context/PlayerContext";
import { NowPlayingMediaMode, NowPlayingTab } from "../../types";
import { QueueView } from "../QueueView/QueueView";
import { LyricsView } from "../LyricsView/LyricsView";
import { SpectrumVisualizer } from "../Visualizer/SpectrumVisualizer";
import { MotionCover } from "./MotionCover";
import { NowPlayingVideo } from "./NowPlayingVideo";
import { VinylStage } from "./VinylStage";

const MEDIA_MODE_ORDER: NowPlayingMediaMode[] = ["music", "video", "vinyl"];

export function NowPlayingDrawer() {
  const {
    currentTrack,
    nowPlayingTab,
    setNowPlayingTab,
    nowPlayingMediaMode,
    setNowPlayingMediaMode,
    activeVideoId,
    getExactPlaybackTime,
    subscribePlaybackSync,
    activeQueue,
    crossfadeSeconds,
    cycleCrossfade,
    isPlaying,
    togglePlayPause,
    isMiniPlayer,
    isDrawerClosing,
    closeNowPlaying,
  } = usePlayer();

  const resolvedVideoId = activeVideoId ?? currentTrack?.id ?? null;

  // Mantém o buffer de vídeo aquecido (pausado, 0% CPU) para a mesma faixa nos modos Música/Vídeo
  const [warmVideoTrackId, setWarmVideoTrackId] = useState<string | null>(() =>
    nowPlayingMediaMode === "video" ? resolvedVideoId : null
  );
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);
  const [isLyricsFocusMode, setIsLyricsFocusMode] = useState(false);
  const [isVinylFullscreen, setIsVinylFullscreen] = useState(false);
  const [isVinylExiting, setIsVinylExiting] = useState(false);
  const [hasSeenModeChange, setHasSeenModeChange] = useState(false);
  const prevMediaModeRef = useRef<NowPlayingMediaMode>(nowPlayingMediaMode);
  const vinylExitTimerRef = useRef<number | null>(null);
  const isVinylFullscreenRef = useRef(false);
  isVinylFullscreenRef.current = isVinylFullscreen;
  const isTransitioningFsRef = useRef(false);

  // Coordena transição suave GPU (fade + scale) ao alternar entre Música, Vídeo e Vinil (CORRECOES #02)
  useEffect(() => {
    const prev = prevMediaModeRef.current;
    if (prev !== nowPlayingMediaMode) {
      setHasSeenModeChange(true);
      if (prev === "vinyl" && nowPlayingMediaMode !== "vinyl") {
        setIsVinylExiting(true);
        if (vinylExitTimerRef.current !== null) {
          window.clearTimeout(vinylExitTimerRef.current);
        }
        vinylExitTimerRef.current = window.setTimeout(() => {
          setIsVinylExiting(false);
          vinylExitTimerRef.current = null;
        }, 180);
      } else if (nowPlayingMediaMode === "vinyl") {
        setIsVinylExiting(false);
        if (vinylExitTimerRef.current !== null) {
          window.clearTimeout(vinylExitTimerRef.current);
          vinylExitTimerRef.current = null;
        }
      }
      prevMediaModeRef.current = nowPlayingMediaMode;
    }
  }, [nowPlayingMediaMode]);

  useEffect(() => {
    return () => {
      if (vinylExitTimerRef.current !== null) {
        window.clearTimeout(vinylExitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setIsVideoFrameReady(false);
  }, [resolvedVideoId]);

  useEffect(() => {
    if (nowPlayingMediaMode === "video") {
      setWarmVideoTrackId(resolvedVideoId);
    } else if (nowPlayingMediaMode === "vinyl") {
      // No modo Vinil imersivo, desmonta vídeo completamente (0% CPU/memória de vídeo)
      setWarmVideoTrackId(null);
    } else {
      setWarmVideoTrackId((prev) => (prev === resolvedVideoId ? prev : null));
    }
  }, [resolvedVideoId, nowPlayingMediaMode]);

  useEffect(() => {
    if (nowPlayingTab !== "lyrics" && isLyricsFocusMode) {
      setIsLyricsFocusMode(false);
    }
  }, [nowPlayingTab, isLyricsFocusMode]);

  const applyWindowFullscreen = useCallback(async (target: boolean) => {
    isTransitioningFsRef.current = true;
    isVinylFullscreenRef.current = target;
    try {
      const confirmed = await invoke<boolean>("set_window_fullscreen", {
        fullscreen: target,
      });
      const resolved = typeof confirmed === "boolean" ? confirmed : target;
      setIsVinylFullscreen(resolved);
      isVinylFullscreenRef.current = resolved;
    } catch {
      // Mantém estado visual local em ambientes sem runtime Tauri (ex: testes jsdom)
      setIsVinylFullscreen(target);
      isVinylFullscreenRef.current = target;
    } finally {
      window.setTimeout(() => {
        isTransitioningFsRef.current = false;
      }, 180);
    }
  }, []);

  // Garante saída limpa da Tela Cheia ao sair do Modo Vinil, entrar no Mini Player ou desmontar a gaveta
  useEffect(() => {
    if ((nowPlayingMediaMode !== "vinyl" || isMiniPlayer) && isVinylFullscreenRef.current) {
      void applyWindowFullscreen(false);
    }
  }, [nowPlayingMediaMode, isMiniPlayer, applyWindowFullscreen]);

  // Sincroniza estado caso o SO saia da Tela Cheia externamente (ex.: Alt+Enter / Win+Down)
  useEffect(() => {
    if (nowPlayingMediaMode !== "vinyl") return;

    let cancelled = false;
    let resizeDebounce: number | null = null;
    const syncFullscreenState = () => {
      if (isTransitioningFsRef.current) return;
      if (resizeDebounce !== null) window.clearTimeout(resizeDebounce);
      resizeDebounce = window.setTimeout(() => {
        if (cancelled || isTransitioningFsRef.current) return;
        invoke<boolean>("is_window_fullscreen")
          .then((actual) => {
            if (cancelled || isTransitioningFsRef.current || typeof actual !== "boolean") return;
            if (actual !== isVinylFullscreenRef.current) {
              setIsVinylFullscreen(actual);
              isVinylFullscreenRef.current = actual;
            }
          })
          .catch(() => {});
      }, 160);
    };

    window.addEventListener("resize", syncFullscreenState);
    return () => {
      cancelled = true;
      if (resizeDebounce !== null) window.clearTimeout(resizeDebounce);
      window.removeEventListener("resize", syncFullscreenState);
    };
  }, [nowPlayingMediaMode]);

  useEffect(() => {
    return () => {
      if (isVinylFullscreenRef.current) {
        invoke("set_window_fullscreen", { fullscreen: false }).catch(() => {});
      }
    };
  }, []);

  const isVideoMode = nowPlayingMediaMode === "video";
  const isVinylMode = nowPlayingMediaMode === "vinyl";
  // Síncrono no render (sem atraso de 1 frame do useEffect): evita montar animate-drawer-in (opacity: 0)
  // no primeiro frame ao sair do Vinil e dar flash duplo da Biblioteca/Home.
  const isComingFromVinyl =
    !isVinylMode && (isVinylExiting || prevMediaModeRef.current === "vinyl");
  const isEnteringVinyl =
    isVinylMode && (hasSeenModeChange || prevMediaModeRef.current !== "vinyl");
  const isFocusActive =
    !isVinylMode && isSidePanelOpen && nowPlayingTab === "lyrics" && isLyricsFocusMode;
  const shouldMountVideo =
    !isVinylMode &&
    !isFocusActive &&
    (isVideoMode || (Boolean(resolvedVideoId) && warmVideoTrackId === resolvedVideoId));
  const isShowingVideoSurface = isVideoMode && isVideoFrameReady;

  const handleSwitchToMusic = useCallback(() => {
    setNowPlayingMediaMode("music");
  }, [setNowPlayingMediaMode]);

  const handleSelectTab = useCallback(
    (tab: NowPlayingTab) => {
      setNowPlayingTab(tab);
      setIsSidePanelOpen(true);
      if (tab !== "lyrics") {
        setIsLyricsFocusMode(false);
      }
    },
    [setNowPlayingTab]
  );

  const toggleSidePanel = useCallback(() => {
    setIsSidePanelOpen((prev) => {
      if (prev) {
        setIsLyricsFocusMode(false);
      }
      return !prev;
    });
  }, []);

  const toggleLyricsFocusMode = useCallback(() => {
    setIsSidePanelOpen(true);
    setIsLyricsFocusMode((prev) => !prev);
  }, []);

  const toggleVinylFullscreen = useCallback(() => {
    void applyWindowFullscreen(!isVinylFullscreenRef.current);
  }, [applyWindowFullscreen]);

  const exitVinylFullscreen = useCallback(() => {
    if (isVinylFullscreenRef.current) {
      void applyWindowFullscreen(false);
    }
  }, [applyWindowFullscreen]);

  // Escape determinístico no Modo Vídeo Teatro / Teatro Geral (CORRECOES #11):
  // Se o painel lateral estiver oculto (Modo Teatro), Escape primeiro restaura o painel (ou fecha a gaveta no 2º Escape).
  useEffect(() => {
    if (isVinylMode || isSidePanelOpen) return;
    const handleTheaterEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (
        typeof document !== "undefined" &&
        document.querySelector(
          '[role="dialog"], [data-context-menu="true"], [role="menu"], [role="listbox"]'
        )
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setIsSidePanelOpen(true);
    };
    window.addEventListener("keydown", handleTheaterEscape, true);
    return () => window.removeEventListener("keydown", handleTheaterEscape, true);
  }, [isVinylMode, isSidePanelOpen]);

  const handleMediaToggleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        const curIdx = MEDIA_MODE_ORDER.indexOf(nowPlayingMediaMode);
        const safeIdx = curIdx === -1 ? 0 : curIdx;
        const step = e.key === "ArrowRight" ? 1 : -1;
        const nextIdx = (safeIdx + step + MEDIA_MODE_ORDER.length) % MEDIA_MODE_ORDER.length;
        setNowPlayingMediaMode(MEDIA_MODE_ORDER[nextIdx]);
      }
    },
    [nowPlayingMediaMode, setNowPlayingMediaMode]
  );

  const activeModeIndex = Math.max(0, MEDIA_MODE_ORDER.indexOf(nowPlayingMediaMode));

  const MediaModeSwitcher = (
    <div
      role="tablist"
      aria-label="Alternar entre música, vídeo e vinil"
      onKeyDown={handleMediaToggleKeyDown}
      className={`relative z-20 grid grid-cols-3 items-center bg-[#0e111b]/94 backdrop-blur-xl p-1 h-9 rounded-full border border-white/[0.11] shadow-[0_12px_28px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)] shrink-0 overflow-hidden ${
        isVinylMode ? "" : isVideoMode ? "mb-3.5" : "mb-5"
      }`}
    >
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-gradient-to-b from-white/[0.22] to-white/[0.11] border border-white/[0.18] shadow-[0_2px_8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none will-change-transform"
        style={{
          transform: `translate3d(${activeModeIndex * 100}%, 0, 0)`,
        }}
      />

      <button
        type="button"
        role="tab"
        aria-selected={nowPlayingMediaMode === "music"}
        onClick={() => setNowPlayingMediaMode("music")}
        className={`relative z-10 flex items-center justify-center px-4 h-full rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          nowPlayingMediaMode === "music"
            ? "text-white"
            : "text-[#8c91a4] hover:text-white"
        }`}
      >
        Música
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={nowPlayingMediaMode === "video"}
        onClick={() => setNowPlayingMediaMode("video")}
        className={`relative z-10 flex items-center justify-center px-4 h-full rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          nowPlayingMediaMode === "video"
            ? "text-white"
            : "text-[#8c91a4] hover:text-white"
        }`}
      >
        Vídeo
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={nowPlayingMediaMode === "vinyl"}
        onClick={() => setNowPlayingMediaMode("vinyl")}
        className={`relative z-10 flex items-center justify-center px-4 h-full rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          nowPlayingMediaMode === "vinyl"
            ? "text-white"
            : "text-[#8c91a4] hover:text-white"
        }`}
      >
        Vinil
      </button>
    </div>
  );

  // Largura adaptativa da coluna direita nos modos Música e Vídeo
  const sidePanelLayoutClass = isFocusActive
    ? "w-full h-full flex-1"
    : nowPlayingTab === "lyrics"
    ? isVideoMode
      ? "w-full h-[50%] lg:h-full lg:w-[440px] xl:w-[520px] 2xl:w-[580px] shrink-0"
      : "w-full h-[54%] lg:h-full lg:w-[52%] xl:w-[55%] 2xl:w-[56%] lg:max-w-[960px] shrink-0"
    : "w-full h-[46%] lg:h-full lg:w-[370px] xl:w-[410px] 2xl:w-[430px] shrink-0";

  return (
    <>
      {!isVinylMode && (
        <div
          className={`absolute inset-0 z-30 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0b0c10] ${
            isDrawerClosing
              ? "animate-drawer-out pointer-events-none"
              : hasSeenModeChange || isComingFromVinyl
              ? ""
              : "animate-drawer-in"
          }`}
        >
          <div className="flex-1 flex flex-col lg:flex-row min-w-0 min-h-0 overflow-hidden">
      {/* PALCO ESQUERDO (Mídia: Alternador [Música | Vídeo | Vinil] direto sobre a Capa/Vídeo + Metadados limpos) */}
      {/* Sem `key` por modo: mantém MediaModeSwitcher, MotionCover e NowPlayingVideo montados (zero flicker/pop-in) */}
      {!isFocusActive && (
        <div className="flex-1 min-w-0 min-h-0 px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-6 flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-b from-[#10121a]/85 to-[#0a0b10]/95">
          {/* Camadas Radiantes de Aurora via radial-gradient puro (zero artefato de borda branca WebView2 — CORRECOES #07) */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div
              className="absolute inset-0 opacity-55 pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle at 46% 44%, var(--aurora-1-glow) 0%, transparent 56%), radial-gradient(circle at 56% 58%, var(--aurora-2) 0%, transparent 64%)",
              }}
            />
          </div>

          {/* Barra flutuante discreta no canto superior direito APENAS no Modo Teatro */}
          {!isSidePanelOpen && (
            <div className="absolute top-5 right-5 z-30 flex items-center gap-1 bg-[#131622]/90 backdrop-blur-md border border-white/[0.08] p-1 h-9 rounded-full shadow-xl">
              <button
                type="button"
                onClick={() => handleSelectTab("queue")}
                title="Abrir Fila de Reprodução"
                className="flex items-center gap-1.5 px-3 h-7 rounded-full text-xs font-semibold text-[#a0a5b8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>Fila</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab("lyrics")}
                title="Abrir Letras"
                className="flex items-center gap-1.5 px-3 h-7 rounded-full text-xs font-semibold text-[#a0a5b8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <Mic2 className="w-3.5 h-3.5" />
                <span>Letras</span>
              </button>
              <div className="w-px h-4 bg-white/[0.08] mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={toggleSidePanel}
                aria-pressed={true}
                aria-label="Exibir painel de fila e letras"
                title="Sair do Modo Teatro"
                className="w-7 h-7 rounded-full bg-[var(--accent-subtle)] text-[var(--accent-text)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={closeNowPlaying}
                title="Fechar gaveta de reprodução (Esc)"
                aria-label="Fechar gaveta de reprodução"
                className="w-7 h-7 rounded-full text-[#8c91a4] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Bloco Central Coeso: [Música | Vídeo | Vinil] colado logo acima da Capa/Vídeo + Metadados */}
          <div
            className={`relative z-10 w-full flex flex-col items-center justify-center ${
              isVideoMode ? "flex-1 min-h-0 max-w-[1280px]" : "max-w-xl"
            }`}
          >
            {MediaModeSwitcher}

            {/* Palco Expansivo com crossfade 100% GPU entre Capa e Vídeo */}
            <div
              className={`relative z-10 w-full flex items-center justify-center ${
                isVideoMode ? "flex-1 min-h-0" : "shrink-0"
              }`}
            >
              <div
                aria-hidden={isShowingVideoSurface}
                className={`flex items-center justify-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform] ${
                  isVideoMode ? "absolute inset-0" : "relative"
                } ${
                  isShowingVideoSurface
                    ? "opacity-0 scale-95 pointer-events-none"
                    : "opacity-100 scale-100"
                }`}
              >
                <MotionCover track={currentTrack} isPlaying={isPlaying} />
              </div>

              {shouldMountVideo && (
                <div
                  className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform] ${
                    isVideoMode
                      ? "opacity-100 scale-100 pointer-events-auto"
                      : "opacity-0 scale-[0.985] pointer-events-none"
                  }`}
                >
                  <NowPlayingVideo
                    track={currentTrack}
                    videoId={resolvedVideoId}
                    isActive={isVideoMode}
                    isPlaying={isPlaying}
                    getExactPlaybackTime={getExactPlaybackTime}
                    subscribePlaybackSync={subscribePlaybackSync}
                    onFrameReadyChange={setIsVideoFrameReady}
                    onSwitchToMusic={handleSwitchToMusic}
                    onTogglePlayPause={togglePlayPause}
                  />
                </div>
              )}
            </div>

            {/* Metadados da Faixa Atual */}
            <div
              key={currentTrack?.id || "empty-drawer-meta"}
              className={`relative z-10 text-center max-w-2xl w-full px-2 shrink-0 animate-view-fade ${
                isVideoMode ? "mt-3.5" : "mt-6"
              }`}
            >
              <h2 className="text-base sm:text-lg lg:text-xl font-extrabold text-white tracking-tight truncate drop-shadow-md">
                {currentTrack?.title || "Nenhuma faixa selecionada"}
              </h2>
              <div className="mt-1 flex items-center justify-center gap-1.5 text-sm min-w-0">
                {currentTrack?.artist ? (
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent("tetplayer:search-artist", {
                          detail: {
                            query: currentTrack.artist,
                            artistId: currentTrack.artist_id,
                          },
                        })
                      );
                    }}
                    title={`Ir para o artista ${currentTrack.artist}`}
                    className="font-semibold text-[var(--accent-text)] truncate hover:underline cursor-pointer transition-colors focus-visible:outline-none focus-visible:underline"
                  >
                    {currentTrack.artist}
                  </button>
                ) : (
                  <span className="font-semibold text-[var(--accent-text)] truncate">TetPlayer</span>
                )}
                {currentTrack?.album && (
                  <>
                    <span className="text-[#5e6479] select-none shrink-0" aria-hidden="true">
                      •
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(
                          new CustomEvent("tetplayer:open-album", {
                            detail: {
                              albumId: currentTrack.album_id,
                              albumTitle: currentTrack.album,
                              artist: currentTrack.artist,
                              artworkUrl: currentTrack.artwork_url,
                            },
                          })
                        );
                      }}
                      title={`Ver álbum ${currentTrack.album}`}
                      className="text-xs text-[#8c91a4] hover:text-[var(--accent-text)] hover:underline truncate font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:underline"
                    >
                      {currentTrack.album}
                    </button>
                  </>
                )}
              </div>

              {/* Visualizador de Espectro Dinâmico apenas no modo Música */}
              {!isVideoMode && (
                <div className="mt-4 w-full max-w-[280px] mx-auto">
                  <SpectrumVisualizer
                    isPlaying={isPlaying}
                    track={currentTrack}
                    variant="full"
                    barCount={16}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COLUNA LATERAL DIREITA UNIFICADA: Header próprio ([Fila | Letras] + utilitários) */}
      {isSidePanelOpen && (
        <div
          className={`${sidePanelLayoutClass} flex flex-col min-h-0 overflow-hidden relative bg-[#0c0e15] ${
            isFocusActive ? "" : "border-t lg:border-t-0 lg:border-l border-white/[0.06]"
          }`}
        >
          {/* Halo Aurora sutil via radial-gradient puro no Modo Foco nas Letras (zero artefato blur WebView2 — CORRECOES #07) */}
          {isFocusActive && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div
                className="absolute inset-0 opacity-30 pointer-events-none"
                style={{
                  background:
                    "radial-gradient(circle at 38% 42%, var(--aurora-1-glow) 0%, transparent 58%), radial-gradient(circle at 64% 58%, var(--aurora-2) 0%, transparent 62%)",
                }}
              />
            </div>
          )}

          {/* Cabeçalho do Painel Lateral (sem backdrop-blur caro sobre camada animada — CORRECOES #01) */}
          <div className="h-14 px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0 bg-[#0d0f16] z-20">
            <div
              role="tablist"
              aria-label="Visualização da gaveta de reprodução"
              className="relative grid grid-cols-2 items-center bg-[#131622] p-1 h-9 rounded-xl border border-white/[0.06] shadow-inner shrink-0 overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-[9px] bg-[var(--accent)] shadow-md shadow-[var(--accent-glow)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none will-change-transform"
                style={{
                  transform:
                    nowPlayingTab === "queue"
                      ? "translate3d(0%, 0, 0)"
                      : "translate3d(100%, 0, 0)",
                }}
              />

              <button
                type="button"
                role="tab"
                aria-selected={nowPlayingTab === "queue"}
                aria-label="Fila de reprodução"
                onClick={() => handleSelectTab("queue")}
                className={`relative z-10 flex items-center justify-center gap-1.5 px-3 h-full rounded-[9px] text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  nowPlayingTab === "queue"
                    ? "text-white"
                    : "text-[#8c91a4] hover:text-white"
                }`}
              >
                <ListMusic className="w-3.5 h-3.5 shrink-0" />
                <span>Fila</span>
                {activeQueue.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono shrink-0 transition-colors ${
                      nowPlayingTab === "queue"
                        ? "bg-black/30 text-white"
                        : "bg-white/[0.08] text-zinc-300"
                    }`}
                  >
                    {activeQueue.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={nowPlayingTab === "lyrics"}
                aria-label="Letras sincronizadas"
                onClick={() => handleSelectTab("lyrics")}
                className={`relative z-10 flex items-center justify-center gap-1.5 px-3 h-full rounded-[9px] text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  nowPlayingTab === "lyrics"
                    ? "text-white"
                    : "text-[#8c91a4] hover:text-white"
                }`}
              >
                <Mic2 className="w-3.5 h-3.5 shrink-0" />
                <span>Letras</span>
              </button>
            </div>

            {isFocusActive && currentTrack && (
              <div className="hidden sm:flex items-center gap-2.5 min-w-0 max-w-[44%] px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.06]">
                {currentTrack.artwork_url && (
                  <img
                    src={currentTrack.artwork_url}
                    alt={currentTrack.title}
                    className="w-6 h-6 rounded-md object-cover shrink-0"
                  />
                )}
                <div className="min-w-0 flex items-center gap-1.5 text-xs">
                  <span className="font-semibold text-white truncate">{currentTrack.title}</span>
                  <span className="text-[#5e6479] shrink-0" aria-hidden="true">
                    •
                  </span>
                  <span className="text-[var(--accent-text)] font-medium truncate">
                    {currentTrack.artist}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={cycleCrossfade}
                title="Alternar Transição Suave (Crossfade: Desligado / 2s / 3s / 5s / 8s / 12s)"
                aria-label={`Crossfade ${crossfadeSeconds > 0 ? `${crossfadeSeconds} segundos` : "desligado"}`}
                className={`flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  crossfadeSeconds > 0
                    ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                    : "bg-[#141722] border-[#232735] text-[#8c91a4] hover:text-white"
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                <span className="font-mono text-[11px]">
                  {crossfadeSeconds > 0 ? `${crossfadeSeconds}s` : "Desl."}
                </span>
              </button>

              {nowPlayingTab === "lyrics" && (
                <button
                  type="button"
                  onClick={toggleLyricsFocusMode}
                  aria-pressed={isFocusActive}
                  aria-label={
                    isFocusActive ? "Sair do modo foco nas letras" : "Modo foco nas letras"
                  }
                  title={
                    isFocusActive
                      ? "Sair do Modo Foco nas Letras"
                      : "Modo Foco nas Letras (expandir karaokê)"
                  }
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isFocusActive
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                      : "bg-[#141722] hover:bg-white/10 border-[#232735] text-[#8c91a4] hover:text-white"
                  }`}
                >
                  {isFocusActive ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              )}

              {/* Mantém posição X fixa do botão Modo Foco (Lei de Fitts — CORRECOES #10): desabilita em vez de desmontar */}
              <button
                type="button"
                disabled={isFocusActive}
                onClick={toggleSidePanel}
                aria-pressed={false}
                aria-label="Modo teatro: ocultar painel de fila e letras"
                title={
                  isFocusActive
                    ? "Saia do Modo Foco para ativar o Modo Teatro"
                    : "Modo Teatro (ocultar painel lateral)"
                }
                className={`w-8 h-8 rounded-lg bg-[#141722] border border-[#232735] text-[#8c91a4] flex items-center justify-center transition-[color,background-color,opacity] shrink-0 ${
                  isFocusActive
                    ? "opacity-35 cursor-not-allowed"
                    : "hover:bg-white/10 hover:text-white cursor-pointer"
                }`}
              >
                <PanelRightClose className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={closeNowPlaying}
                title="Fechar gaveta de reprodução (Esc)"
                aria-label="Fechar gaveta de reprodução"
                className="w-8 h-8 rounded-lg bg-[#141722] hover:bg-white/10 border border-[#232735] text-[#8c91a4] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Conteúdo do Painel Lateral (Fila ou Letras) */}
          <div
            key={nowPlayingTab}
            className="flex-1 flex flex-col min-h-0 overflow-hidden animate-view-fade relative z-10"
          >
            {nowPlayingTab === "queue" ? (
              <QueueView />
            ) : (
              <LyricsView isFocusMode={isFocusActive} isVideoMode={isVideoMode} />
            )}
          </div>
        </div>
      )}
          </div>
        </div>
      )}

      {/* Camada única persistente do Modo Vinil (mesma posição na árvore React):
          - Ao entrar: fundo #07080c opaco + fade/escala suave do VinylStage
          - Ao sair: o MESMO VinylStage (sem remontar/resetar o disco) dissolve suavemente (180ms) sobre o palco Música/Vídeo já pronto */}
      {(isVinylMode || (isComingFromVinyl && !isDrawerClosing)) && (
        <div
          aria-hidden={!isVinylMode || undefined}
          className={`fixed inset-x-0 bottom-0 ${
            isVinylMode && isVinylFullscreen ? "top-0 z-[55]" : "top-10 z-[45]"
          } flex flex-col min-h-0 overflow-hidden bg-[#07080c] ${
            isDrawerClosing
              ? "animate-drawer-out pointer-events-none"
              : !isVinylMode
              ? "pointer-events-none animate-vinyl-mode-exit"
              : ""
          }`}
        >
          <div
            className={`flex-1 flex flex-col min-h-0 w-full ${
              isEnteringVinyl && !isDrawerClosing ? "animate-vinyl-mode-enter" : ""
            }`}
          >
            <VinylStage
              mediaModeSwitcher={MediaModeSwitcher}
              isFullscreen={isVinylMode && isVinylFullscreen}
              onToggleFullscreen={toggleVinylFullscreen}
              onExitFullscreen={exitVinylFullscreen}
              onCloseDrawer={closeNowPlaying}
            />
          </div>
        </div>
      )}
    </>
  );
}
