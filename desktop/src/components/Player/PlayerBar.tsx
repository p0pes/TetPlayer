import { memo, useEffect, useRef } from "react";
import {
  Music,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  ListMusic,
  Mic2,
  Volume2,
  VolumeX,
  Radio,
  Tv,
  Heart,
  Smartphone,
} from "lucide-react";
import { usePlayer } from "../../context/PlayerContext";
import { TimelineScrubber } from "./TimelineScrubber";
import { SpectrumVisualizer } from "../Visualizer/SpectrumVisualizer";
import { AudioOutputControl } from "./AudioOutputControl";
import { SleepTimerControl } from "./SleepTimerControl";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import { useLikedTrack } from "../../services/likes";

export const PlayerBar = memo(function PlayerBar() {
  const {
    currentTrack,
    activeQueue,
    isPlaying,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    isAutoplayRadio,
    toggleAutoplayRadio,
    toggleMiniPlayer,
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
    toggleNowPlaying,
    toggleShuffle,
    cycleRepeatMode,
    handlePrevTrack,
    handleNextTrack,
    togglePlayPause,
    handleSeekTo,
    handleVolumeChange,
    setVolume,
    toggleMute,
    toggleShowQueue,
    toggleShowLyrics,
    sleepTimerMode,
    sleepTimerEndAt,
    startSleepTimer,
    cancelSleepTimer,
    outputRoute,
    mobileHubInfo,
    isMobileHubModalOpen,
    openMobileHubModal,
  } = usePlayer();

  const connectedMobileCount = mobileHubInfo?.connectedClients.length ?? 0;

  const { isLiked, toggleLike } = useLikedTrack(currentTrack);
  const isDrawerOpen = isNowPlayingOpen || showLyrics;
  const volumeWheelRef = useRef<HTMLDivElement | null>(null);
  const volumeStateRef = useRef({ volume, isMuted, setVolume });
  volumeStateRef.current = { volume, isMuted, setVolume };

  useEffect(() => {
    const el = volumeWheelRef.current;
    if (!el) return;
    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { volume: curVol, isMuted: curMuted, setVolume: applyVolume } = volumeStateRef.current;
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      const baseVol = curMuted ? 0 : curVol;
      const nextVol = Math.min(1, Math.max(0, Number((baseVol + step).toFixed(2))));
      applyVolume(nextVol);
    };
    el.addEventListener("wheel", handleNativeWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleNativeWheel);
  }, []);

  return (
    <footer className="relative h-20 shrink-0 border-t border-white/[0.06] bg-[#0b0d14]/92 backdrop-blur-md px-2.5 sm:px-4 md:px-6 grid grid-cols-[minmax(0,1fr)_minmax(236px,1.35fr)_minmax(0,1fr)] items-center gap-2 sm:gap-3 md:gap-5 z-40">
      {/* Ambient Edge Glow sincronizado ao Aurora no vidro da PlayerBar (Item 2.6 — sem clipar popovers) */}
      <div
        aria-hidden="true"
        data-testid="ambient-playerbar-glow-layer"
        className="absolute inset-0 pointer-events-none overflow-hidden z-0"
      >
        <div className="absolute inset-0 ambient-playerbar-glow" />
        <div className="absolute inset-x-0 top-0 h-px ambient-playerbar-edge" />
      </div>

      {/* Faixa Atual e Mini Player Isolado na Extrema Esquerda */}
      <div className="relative z-10 flex items-center gap-1.5 sm:gap-2.5 min-w-0 max-w-[300px]">
        {/* Botão Mini Player Isolado em Destaque na Extrema Esquerda */}
        <button
          type="button"
          onClick={toggleMiniPlayer}
          title="Modo Mini Player Flutuante (Ctrl+M)"
          aria-label="Modo Mini Player"
          className="p-1.5 sm:p-2 rounded-xl text-[#8c91a4] hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-[var(--accent-border)] transition-colors cursor-pointer shrink-0 group"
        >
          <Tv className="w-4 h-4 group-hover:scale-105 group-hover:text-[var(--accent-text)] transition-[transform,color]" />
        </button>

        <button
          type="button"
          onClick={toggleNowPlaying}
          aria-label={isDrawerOpen ? "Recolher gaveta de reprodução" : "Abrir gaveta de reprodução"}
          className="w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-lg bg-[#161924] border border-white/[0.07] overflow-hidden shrink-0 flex items-center justify-center cursor-pointer group relative shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          title={isDrawerOpen ? "Recolher gaveta de reprodução" : "Abrir gaveta de reprodução"}
        >
          {currentTrack?.artwork_url || currentTrack?.id ? (
            <img
              key={currentTrack?.id || "empty-art"}
              src={upgradeArtworkQuality(currentTrack?.artwork_url, currentTrack?.id)}
              alt={currentTrack?.title || "Capa do álbum"}
              referrerPolicy="no-referrer"
              onError={(e) => handleArtworkError(e, currentTrack?.id)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform animate-view-fade"
            />
          ) : (
            <Music className="w-5 h-5 text-[#5e6479]" />
          )}
        </button>

        <div
          role="button"
          tabIndex={0}
          onClick={toggleNowPlaying}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleNowPlaying();
            }
          }}
          className="min-w-0 flex-1 overflow-hidden cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          title={isDrawerOpen ? "Recolher gaveta de reprodução" : "Abrir gaveta de reprodução"}
        >
          <div key={currentTrack?.id || "empty-meta"} className="animate-view-fade">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold text-white truncate hover:text-[var(--accent-text)] transition-colors">
                {currentTrack?.title || "Nenhuma faixa selecionada"}
              </p>
            </div>
            <p className="text-[11px] text-[#8c91a4] truncate">
              <span
                role={currentTrack?.artist ? "button" : undefined}
                tabIndex={currentTrack?.artist ? 0 : undefined}
                onClick={(e) => {
                  if (currentTrack?.artist) {
                    e.stopPropagation();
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
                onKeyDown={(e) => {
                  if (currentTrack?.artist && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    e.stopPropagation();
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
                className={
                  currentTrack?.artist
                    ? "hover:text-white hover:underline cursor-pointer transition-colors focus-visible:outline-none focus-visible:underline"
                    : ""
                }
              >
                {currentTrack?.artist || "Escolha uma playlist para tocar"}
              </span>
            </p>
          </div>
        </div>
        {/* Botão de Curtir Música (Item 5.1) */}
        {currentTrack && (
          <button
            type="button"
            onClick={toggleLike}
            title={isLiked ? "Remover dos favoritos (Descurtir)" : "Adicionar às Músicas Curtidas"}
            aria-label={isLiked ? "Descurtir música" : "Curtir música"}
            className={`p-1.5 rounded-xl transition-[color,transform,background-color] cursor-pointer shrink-0 ${
              isLiked
                ? "text-[var(--accent)] hover:scale-110 drop-shadow-[0_0_8px_var(--accent-glow)]"
                : "text-[#71778c] hover:text-white hover:bg-[#1a1d28]"
            }`}
          >
            <Heart
              className={`w-4 h-4 transition-transform ${
                isLiked ? "fill-current scale-105" : ""
              }`}
            />
          </button>
        )}
      </div>

      {/* Controles Centrais e Scrubber */}
      <div className="relative z-10 w-full min-w-0 max-w-xl justify-self-center flex flex-col items-center justify-center gap-1 sm:gap-1.5 px-0.5 sm:px-2">
        <div className="flex items-center gap-1 sm:gap-2 md:gap-3">
          {/* Modo Aleatório (Shuffle) */}
          <button
            onClick={toggleShuffle}
            aria-label="Modo aleatório"
            aria-pressed={isShuffle}
            title={`Modo Aleatório [S] (${isShuffle ? "Ativado" : "Desativado"})`}
            className={`p-1.5 sm:p-2 rounded-lg transition-[transform,background-color,color] cursor-pointer relative shrink-0 ${
              isShuffle
                ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] shadow-[0_0_10px_var(--accent-glow)]"
                : "text-[#71778c] hover:text-white hover:bg-[#1a1d28]"
            }`}
          >
            <Shuffle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {isShuffle && (
              <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-1 left-1/2 -translate-x-1/2" />
            )}
          </button>

          {/* Faixa Anterior */}
          <button
            onClick={handlePrevTrack}
            disabled={activeQueue.length === 0}
            aria-label="Faixa anterior"
            title="Faixa Anterior [Media / J]"
            className="text-[#8c91a4] hover:text-white disabled:opacity-30 p-1.5 sm:p-2 rounded-lg hover:bg-[#1a1d28] transition-colors cursor-pointer shrink-0"
          >
            <SkipBack className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
          </button>

          {/* Play / Pause */}
          <button
            onClick={togglePlayPause}
            disabled={!currentTrack}
            aria-label={isPlaying ? "Pausar música" : "Reproduzir música"}
            title="Reproduzir / Pausar [Espaço / Media]"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:scale-105 active:scale-95 disabled:opacity-40 text-black flex items-center justify-center shadow-lg shadow-white/10 transition-transform cursor-pointer shrink-0"
          >
            {isPlaying ? (
              <Pause key="pause-icon" className="w-4 h-4 fill-current animate-icon-pop" />
            ) : (
              <Play key="play-icon" className="w-4 h-4 fill-current ml-0.5 animate-icon-pop" />
            )}
          </button>

          {/* Próxima Faixa */}
          <button
            onClick={handleNextTrack}
            disabled={activeQueue.length === 0}
            aria-label="Próxima faixa"
            title="Próxima Faixa [Media / K]"
            className="text-[#8c91a4] hover:text-white disabled:opacity-30 p-1.5 sm:p-2 rounded-lg hover:bg-[#1a1d28] transition-colors cursor-pointer shrink-0"
          >
            <SkipForward className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
          </button>

          {/* Modo Repetição (Repeat) */}
          <button
            onClick={cycleRepeatMode}
            aria-label={`Modo de repetição: ${
              repeatMode === "off"
                ? "desativada"
                : repeatMode === "all"
                ? "toda a fila"
                : "música atual"
            }`}
            aria-pressed={repeatMode !== "off"}
            title={`Repetição [R]: ${
              repeatMode === "off"
                ? "Desativada"
                : repeatMode === "all"
                ? "Repetir Toda a Fila"
                : "Repetir Música Atual"
            }`}
            className={`p-1.5 sm:p-2 rounded-lg transition-[transform,background-color,color] cursor-pointer relative shrink-0 ${
              repeatMode !== "off"
                ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] shadow-[0_0_10px_var(--accent-glow)]"
                : "text-[#71778c] hover:text-white hover:bg-[#1a1d28]"
            }`}
          >
            {repeatMode === "one" ? (
              <Repeat1 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Repeat className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
            {repeatMode !== "off" && (
              <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-1 left-1/2 -translate-x-1/2" />
            )}
          </button>

          {/* Autoplay Infinito & Rádio Contínua (Sugestão 2.6) */}
          <button
            onClick={toggleAutoplayRadio}
            aria-label="Autoplay Infinito / Rádio Contínua"
            aria-pressed={isAutoplayRadio}
            title={`Autoplay Infinito / Rádio Contínua (${isAutoplayRadio ? "Ativado" : "Desativado"})`}
            className={`p-1.5 sm:p-2 rounded-lg transition-[transform,background-color,color] cursor-pointer relative shrink-0 ${
              isAutoplayRadio
                ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] shadow-[0_0_10px_var(--accent-glow)]"
                : "text-[#71778c] hover:text-white hover:bg-[#1a1d28]"
            }`}
          >
            <Radio className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {isAutoplayRadio && (
              <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-1 left-1/2 -translate-x-1/2" />
            )}
          </button>
        </div>

        {/* Scrubber Timeline Isolado (Sugestão 1.2 e 1.4) */}
        <TimelineScrubber
          disabled={!currentTrack}
          onSeek={handleSeekTo}
          currentTrack={currentTrack}
        />
      </div>

      {/* Fila, Letras, Temporizador, Mobile Hub, Saída de Áudio & Volume (100% Iconográfico + Responsivo sem colisão em 800px) */}
      <div className="relative z-10 flex items-center justify-end gap-0.5 sm:gap-1 md:gap-1.5 min-w-0 justify-self-end">
        {/* Visualizador Mini (oculto quando pausado ou com a gaveta aberta — Seção 6.5.C) */}
        {isPlaying && !isDrawerOpen && (
          <div
            title="Reproduzindo áudio"
            className="hidden 2xl:flex items-center justify-center px-1.5 py-1 shrink-0 opacity-85 animate-view-fade"
          >
            <SpectrumVisualizer isPlaying={isPlaying} track={currentTrack} variant="mini" barCount={4} />
          </div>
        )}

        {/* Botão Fila de Reprodução (Somente-Ícone c/ Ponto Luminoso) */}
        <button
          type="button"
          onClick={toggleShowQueue}
          disabled={!currentTrack}
          aria-label="Exibir fila de reprodução"
          aria-pressed={isDrawerOpen && nowPlayingTab === "queue"}
          title="Fila de Reprodução [Q]"
          className={`p-1.5 sm:p-2 rounded-lg transition-colors cursor-pointer relative disabled:opacity-30 shrink-0 ${
            isDrawerOpen && nowPlayingTab === "queue"
              ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] shadow-[0_0_10px_var(--accent-glow)]"
              : "text-[#8c91a4] hover:text-white hover:bg-[#1a1d28]"
          }`}
        >
          <ListMusic className="w-4 h-4 shrink-0" />
          {isDrawerOpen && nowPlayingTab === "queue" && (
            <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-1 left-1/2 -translate-x-1/2" />
          )}
        </button>

        {/* Botão Letras Sincronizadas (Somente-Ícone c/ Ponto Luminoso) */}
        <button
          type="button"
          onClick={toggleShowLyrics}
          disabled={!currentTrack}
          aria-label="Exibir letras sincronizadas"
          aria-pressed={isDrawerOpen && nowPlayingTab === "lyrics"}
          title="Letras Sincronizadas [L]"
          className={`p-1.5 sm:p-2 rounded-lg transition-colors cursor-pointer relative disabled:opacity-30 shrink-0 ${
            isDrawerOpen && nowPlayingTab === "lyrics"
              ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)] shadow-[0_0_10px_var(--accent-glow)]"
              : "text-[#8c91a4] hover:text-white hover:bg-[#1a1d28]"
          }`}
        >
          <Mic2 className="w-4 h-4 shrink-0" />
          {isDrawerOpen && nowPlayingTab === "lyrics" && (
            <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-1 left-1/2 -translate-x-1/2" />
          )}
        </button>

        {/* Temporizador de Suspensão (Item 4.4) */}
        <SleepTimerControl
          mode={sleepTimerMode}
          endAt={sleepTimerEndAt}
          disabled={!currentTrack}
          onStart={startSleepTimer}
          onCancel={cancelSleepTimer}
        />

        {/* Botão TetPlayer Mobile Hub (oculta em larguras mínimas quando inativo para preservar folga na PlayerBar) */}
        <button
          type="button"
          onClick={openMobileHubModal}
          aria-label="TetPlayer Mobile Hub"
          aria-pressed={isMobileHubModalOpen || outputRoute === "MOBILE_PHONE"}
          title={
            outputRoute === "MOBILE_PHONE"
              ? "Reproduzindo no Celular (Clique para gerenciar)"
              : connectedMobileCount > 0
              ? `Celular conectado (${connectedMobileCount}) — Clique para gerenciar`
              : "Conectar TetPlayer Mobile (Wi-Fi / Bluetooth)"
          }
          className={`p-1.5 sm:p-2 rounded-lg transition-colors cursor-pointer relative shrink-0 ${
            outputRoute === "MOBILE_PHONE" || connectedMobileCount > 0
              ? "inline-flex"
              : "hidden lg:inline-flex"
          } ${
            outputRoute === "MOBILE_PHONE"
              ? "text-emerald-400 bg-emerald-500/15 border border-emerald-500/40"
              : connectedMobileCount > 0
              ? "text-emerald-300 hover:text-white hover:bg-[#1a1d28]"
              : "text-[#8c91a4] hover:text-white hover:bg-[#1a1d28]"
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          {connectedMobileCount > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute bottom-1 left-1/2 -translate-x-1/2" />
          )}
        </button>

        {/* Seletor Rápido de Saída de Áudio (setSinkId / DAC / Fone — Item 1.3) */}
        <AudioOutputControl />

        {/* Volume (Com suporte a Scroll do Mouse em 0 Cliques via passive: false) */}
        <div
          ref={volumeWheelRef}
          title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}% (Role o mouse para ajustar)`}
          className="flex items-center gap-1 sm:gap-1.5 shrink-0 py-1"
        >
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Desativar mudo" : "Ativar mudo"}
            title="Mudo [M]"
            className="p-1 text-[#8c91a4] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            aria-label="Volume de reprodução"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={isMuted ? 0 : volume}
            className="w-12 sm:w-16 md:w-20 lg:w-24 h-1 bg-[#232733] rounded-full accent-[var(--accent)] cursor-pointer"
          />
        </div>
      </div>
    </footer>
  );
});
