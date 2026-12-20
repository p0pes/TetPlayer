import React, { useCallback, useEffect, useState } from "react";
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
import { usePlayer } from "../../context/PlayerContext";
import { NowPlayingTab } from "../../types";
import { QueueView } from "../QueueView/QueueView";
import { LyricsView } from "../LyricsView/LyricsView";
import { SpectrumVisualizer } from "../Visualizer/SpectrumVisualizer";
import { MotionCover } from "./MotionCover";
import { NowPlayingVideo } from "./NowPlayingVideo";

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
    isDrawerClosing,
    closeNowPlaying,
  } = usePlayer();

  const resolvedVideoId = activeVideoId ?? currentTrack?.id ?? null;

  // Mantém o buffer de vídeo aquecido (pausado, 0% CPU) para a mesma faixa enquanto a gaveta permanecer aberta,
  // permitindo alternância instantânea Música <-> Vídeo sem recarregar rede ou perder sincronia.
  const [warmVideoTrackId, setWarmVideoTrackId] = useState<string | null>(() =>
    nowPlayingMediaMode === "video" ? resolvedVideoId : null
  );
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);
  const [isLyricsFocusMode, setIsLyricsFocusMode] = useState(false);

  useEffect(() => {
    setIsVideoFrameReady(false);
  }, [resolvedVideoId]);

  useEffect(() => {
    if (nowPlayingMediaMode === "video") {
      setWarmVideoTrackId(resolvedVideoId);
    } else {
      setWarmVideoTrackId((prev) => (prev === resolvedVideoId ? prev : null));
    }
  }, [resolvedVideoId, nowPlayingMediaMode]);

  useEffect(() => {
    if (nowPlayingTab !== "lyrics" && isLyricsFocusMode) {
      setIsLyricsFocusMode(false);
    }
  }, [nowPlayingTab, isLyricsFocusMode]);

  const isVideoMode = nowPlayingMediaMode === "video";
  const isFocusActive = isSidePanelOpen && nowPlayingTab === "lyrics" && isLyricsFocusMode;
  const shouldMountVideo =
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

  const handleMediaToggleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        setNowPlayingMediaMode(nowPlayingMediaMode === "music" ? "video" : "music");
      }
    },
    [nowPlayingMediaMode, setNowPlayingMediaMode]
  );

  // Largura adaptativa da coluna direita:
  // - Modo Foco nas Letras: 100% da gaveta (karaokê limpo com 0% CPU no palco esquerdo)
  // - Modo Música + Letras: 52–56% para tipografia grande e confortável sem espaço morto
  // - Modo Vídeo + Letras: preserva 16:9 amplo no vídeo com painel lateral de letras bem legível
  // - Fila: largura compacta equilibrada
  const sidePanelLayoutClass = isFocusActive
    ? "w-full h-full flex-1"
    : nowPlayingTab === "lyrics"
    ? isVideoMode
      ? "w-full h-[50%] lg:h-full lg:w-[440px] xl:w-[520px] 2xl:w-[580px] shrink-0"
      : "w-full h-[54%] lg:h-full lg:w-[52%] xl:w-[55%] 2xl:w-[56%] lg:max-w-[960px] shrink-0"
    : "w-full h-[46%] lg:h-full lg:w-[370px] xl:w-[410px] 2xl:w-[430px] shrink-0";

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-[#0b0c10] ${
        isDrawerClosing ? "animate-drawer-out pointer-events-none" : "animate-drawer-in"
      }`}
    >
      {/* PALCO ESQUERDO (Mídia: Alternador [Música | Vídeo] direto sobre a Capa/Vídeo + Metadados limpos) */}
      {!isFocusActive && (
      <div className="flex-1 min-w-0 min-h-0 px-5 py-5 sm:px-8 sm:py-6 lg:px-10 lg:py-6 flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-b from-[#10121a]/85 to-[#0a0b10]/95">
        {/* Camadas Radiantes de Aurora */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
          <div className="w-96 h-96 sm:w-[460px] sm:h-[460px] rounded-full aurora-cover-aura-1 blur-[70px] opacity-90 scale-110 pointer-events-none" />
          <div className="w-[520px] h-[520px] sm:w-[640px] sm:h-[640px] rounded-full aurora-cover-aura-2 blur-[100px] opacity-80 scale-125 pointer-events-none" />
          <div
            className="absolute inset-0 opacity-40 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle at center, var(--aurora-1-glow) 0%, transparent 72%)",
            }}
          />
        </div>

        {/* Barra flutuante discreta no canto superior direito APENAS no Modo Teatro (mesma altura/raio da pílula [Música | Vídeo]) */}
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

        {/* Bloco Central Coeso: [Música | Vídeo] colado logo acima da Capa/Vídeo + Metadados */}
        <div
          className={`relative z-10 w-full flex flex-col items-center justify-center ${
            isVideoMode
              ? "flex-1 min-h-0 max-w-[1280px]"
              : "max-w-xl"
          }`}
        >
          {/* Alternador Deslizante Música / Vídeo diretamente ancorado acima da mídia (estilo YouTube Music) */}
          <div
            role="tablist"
            aria-label="Alternar entre música e vídeo"
            onKeyDown={handleMediaToggleKeyDown}
            className={`relative z-20 grid grid-cols-2 items-center bg-[#131622]/90 backdrop-blur-md p-1 h-9 rounded-full border border-white/[0.08] shadow-inner shrink-0 overflow-hidden ${
              isVideoMode ? "mb-3.5" : "mb-5"
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white/[0.16] border border-white/[0.10] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none will-change-transform"
              style={{
                transform:
                  nowPlayingMediaMode === "music"
                    ? "translate3d(0%, 0, 0)"
                    : "translate3d(100%, 0, 0)",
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
          </div>

          {/* Palco Expansivo com crossfade 100% GPU entre Capa e Vídeo (aspect ratio dinâmico sem tarjas pretas) */}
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
                className={`absolute inset-0 flex items-center justify-center ${
                  isVideoMode ? "pointer-events-auto" : "pointer-events-none"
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
              <p
                onClick={() => {
                  if (currentTrack?.artist) {
                    window.dispatchEvent(
                      new CustomEvent("tetplayer:search-artist", {
                        detail: {
                          query: currentTrack.artist,
                          artistId: currentTrack.artist_id,
                        },
                      })
                    );
                  }
                }}
                title={currentTrack?.artist ? `Ir para o artista ${currentTrack.artist}` : undefined}
                className={`font-semibold text-[var(--accent-text)] truncate ${
                  currentTrack?.artist ? "hover:underline cursor-pointer transition-colors" : ""
                }`}
              >
                {currentTrack?.artist || "TetPlayer"}
              </p>
              {currentTrack?.album && (
                <>
                  <span className="text-[#5e6479] select-none shrink-0" aria-hidden="true">
                    •
                  </span>
                  <p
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
                    className="text-xs text-[#8c91a4] hover:text-[var(--accent-text)] hover:underline truncate font-medium cursor-pointer transition-colors"
                  >
                    {currentTrack.album}
                  </p>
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

      {/* COLUNA LATERAL DIREITA UNIFICADA: Header próprio ([Fila | Letras] + utilitários) diretamente sobre o conteúdo */}
      {isSidePanelOpen && (
        <div
          className={`${sidePanelLayoutClass} flex flex-col min-h-0 overflow-hidden relative bg-[#0c0e15] ${
            isFocusActive ? "" : "border-t lg:border-t-0 lg:border-l border-white/[0.06]"
          }`}
        >
          {/* Halo Aurora sutil apenas no Modo Foco nas Letras (contraste alto para leitura) */}
          {isFocusActive && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
              <div className="w-[520px] h-[520px] rounded-full aurora-cover-aura-1 blur-[110px] opacity-40 pointer-events-none" />
              <div className="w-[680px] h-[680px] rounded-full aurora-cover-aura-2 blur-[140px] opacity-30 pointer-events-none" />
            </div>
          )}

          {/* Cabeçalho do Painel Lateral: Abas alinhadas diretamente sobre Fila/Letras + controles compactos */}
          <div className="h-14 px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0 bg-[#0d0f16]/90 backdrop-blur-md z-20">
            {/* Abas Fila / Letras com indicador deslizante GPU (translate3d) */}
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

            {/* Chip discreto da faixa atual no Modo Foco nas Letras */}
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

            {/* Utilitários compactos do painel: Crossfade, Modo Foco (Letras), Modo Teatro, Fechar */}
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
                  {crossfadeSeconds > 0 ? `${crossfadeSeconds}s` : "Off"}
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

              {!isFocusActive && (
                <button
                  type="button"
                  onClick={toggleSidePanel}
                  aria-pressed={false}
                  aria-label="Modo teatro: ocultar painel de fila e letras"
                  title="Modo Teatro (ocultar painel lateral)"
                  className="w-8 h-8 rounded-lg bg-[#141722] hover:bg-white/10 border border-[#232735] text-[#8c91a4] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <PanelRightClose className="w-4 h-4" />
                </button>
              )}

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
  );
}
