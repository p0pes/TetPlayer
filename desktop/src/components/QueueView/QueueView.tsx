import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, Play, Pause, Trash2, ListMusic, ListPlus, MoreVertical, GripVertical } from "lucide-react";
import { Track } from "../../types";
import { usePlayer } from "../../context/PlayerContext";
import { usePlaybackProgress } from "../../context/PlaybackProgressContext";
import { useUiDensity } from "../../hooks/useUiDensity";
import { formatTime } from "../../hooks/useLyrics";
import { formatTrackCount } from "../../utils/formatters";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import { useNetworkStatus } from "../../services/network";
import { DownloadsService } from "../../services/downloads";

const VIRTUAL_THRESHOLD = 40;

const LiveDurationText = React.memo(function LiveDurationText() {
  const { duration } = usePlaybackProgress();
  return <>{formatTime(duration)}</>;
});

export function QueueView() {
  const { isOnline } = useNetworkStatus();
  const uiDensity = useUiDensity();
  const {
    currentTrack,
    pastTracks,
    upcomingTracks,
    showPastTracks,
    setShowPastTracks,
    isPlaying,
    isNowPlayingOpen,
    nowPlayingTab,
    togglePlayPause,
    handlePlayFromQueue,
    handleRemoveFromQueue,
    handleClearUpcomingQueue,
    handleReorderQueue,
    currentQueueIndex,
    openContextMenu,
  } = usePlayer();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const nowPlayingAnchorRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);

  // Ao abrir a aba Fila com faixas anteriores expandidas, posiciona o scroll em "Tocando Agora"
  // para que a música atual e "A Seguir" fiquem imediatamente visíveis (evitando ficar preso no topo do histórico)
  useEffect(() => {
    if (!isNowPlayingOpen || nowPlayingTab !== "queue") {
      hasAutoScrolledRef.current = false;
      return;
    }
    if (hasAutoScrolledRef.current) return;
    if (pastTracks.length === 0 || !showPastTracks) {
      hasAutoScrolledRef.current = true;
      return;
    }
    const container = scrollContainerRef.current;
    const anchor = nowPlayingAnchorRef.current;
    if (!container || !anchor) return;

    hasAutoScrolledRef.current = true;
    const frame = window.requestAnimationFrame(() => {
      if (!scrollContainerRef.current || !nowPlayingAnchorRef.current) return;
      const targetTop = Math.max(0, nowPlayingAnchorRef.current.offsetTop - 20);
      scrollContainerRef.current.scrollTop = targetTop;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isNowPlayingOpen, nowPlayingTab, currentTrack?.id, pastTracks.length, showPastTracks]);

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const pointerDragRef = useRef<{
    fromIdx: number;
    overIdx: number | null;
    trackId: string;
    startQueueIndex: number;
  } | null>(null);
  const currentQueueIndexRef = useRef(currentQueueIndex);
  currentQueueIndexRef.current = currentQueueIndex;
  const upcomingTracksRef = useRef(upcomingTracks);
  upcomingTracksRef.current = upcomingTracks;

  useEffect(() => {
    if (draggedIdx === null) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (!pointerDragRef.current) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest("[data-queue-idx]") as HTMLElement | null;
      if (row) {
        const idx = parseInt(row.getAttribute("data-queue-idx") || "", 10);
        if (!isNaN(idx) && idx !== pointerDragRef.current.overIdx) {
          pointerDragRef.current.overIdx = idx;
          setDragOverIdx(idx);
        }
      }
    };

    const handlePointerUp = () => {
      const state = pointerDragRef.current;
      pointerDragRef.current = null;
      if (state && state.overIdx !== null) {
        let resolvedFromIdx = state.fromIdx;
        if (currentQueueIndexRef.current !== state.startQueueIndex) {
          const relIdx = upcomingTracksRef.current.findIndex((t) => t.id === state.trackId);
          if (relIdx === -1) {
            setDraggedIdx(null);
            setDragOverIdx(null);
            return;
          }
          resolvedFromIdx = currentQueueIndexRef.current + 1 + relIdx;
        }
        const minUpcomingIdx = currentQueueIndexRef.current + 1;
        const maxUpcomingIdx = currentQueueIndexRef.current + upcomingTracksRef.current.length;
        if (
          state.overIdx >= minUpcomingIdx &&
          state.overIdx <= maxUpcomingIdx &&
          resolvedFromIdx !== state.overIdx
        ) {
          handleReorderQueue(resolvedFromIdx, state.overIdx);
        }
      }
      setDraggedIdx(null);
      setDragOverIdx(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggedIdx, handleReorderQueue]);

  const handleStartPointerDrag = (actualIdx: number, trackId: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    pointerDragRef.current = {
      fromIdx: actualIdx,
      overIdx: actualIdx,
      trackId,
      startQueueIndex: currentQueueIndexRef.current,
    };
    setDraggedIdx(actualIdx);
    setDragOverIdx(actualIdx);
  };

  return (
    <div ref={scrollContainerRef} className="relative flex-1 overflow-y-auto p-6 space-y-6">
      {/* 1. Músicas que já passaram (Tocadas Anteriormente) */}
      {pastTracks.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-1">
            <button
              onClick={() => setShowPastTracks((prev) => !prev)}
              aria-expanded={showPastTracks}
              className="flex items-center gap-1.5 text-xs font-bold text-[#71778c] hover:text-white uppercase tracking-wider transition-colors cursor-pointer"
            >
              <span>Músicas que Já Passaram ({pastTracks.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${showPastTracks ? "rotate-180" : "rotate-0"
                  }`}
              />
            </button>
          </div>

          {showPastTracks && (
            <div className="space-y-1 opacity-70 hover:opacity-100 transition-opacity animate-view-fade">
              {pastTracks.map((track, idx) => {
                const isUnavailableOffline = !isOnline && !DownloadsService.isDownloaded(track.id);
                return (
                <div
                  key={`past-${track.id}-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handlePlayFromQueue(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handlePlayFromQueue(idx);
                    }
                  }}
                  onContextMenu={(e) => openContextMenu(e, track)}
                  className={`flex items-center justify-between gap-3 ${
                    uiDensity === "compact" ? "p-1.5" : uiDensity === "comfortable" ? "p-3" : "p-2.5"
                  } rounded-xl bg-[#12141c]/60 hover:bg-[#1a1e2c] border border-transparent hover:border-[#282d3d] transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] [content-visibility:auto] [contain-intrinsic-size:0_56px] ${
                    isUnavailableOffline ? "opacity-40" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-5 flex items-center justify-center shrink-0">
                      <span className="text-[11px] font-mono text-[#52576b] group-hover:hidden">
                        {idx + 1}
                      </span>
                      <Play className="w-3 h-3 fill-current hidden group-hover:block text-white" />
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-[#1a1d27] overflow-hidden shrink-0">
                      <img
                        src={upgradeArtworkQuality(track.artwork_url, track.id, "thumb")}
                        alt={track.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleArtworkError(e, track.id)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#c4c8d8] truncate group-hover:text-white">
                        {track.title}
                      </p>
                      <p className="text-[11px] text-[#71778c] truncate">
                        {track.artist}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {track.duration && (
                      <span className="text-[11px] font-mono text-[#52576b]">
                        {track.duration}
                      </span>
                    )}
                    <button
                      title="Mais opções"
                      aria-label="Mais opções"
                      onClick={(e) => {
                        e.stopPropagation();
                        openContextMenu(e, track);
                      }}
                      className="p-1 rounded-lg text-[#71778c] hover:text-white hover:bg-[#252b3d] opacity-80 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. Faixa Atual: Tocando Agora */}
      {currentTrack && (
        <div ref={nowPlayingAnchorRef} className="space-y-2">
          <span className="text-xs font-bold text-[var(--accent-text)] uppercase tracking-wider flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full bg-[var(--accent)] ${
                isPlaying ? "animate-ping" : "opacity-60"
              }`}
            />
            Tocando Agora
          </span>
          <div
            onContextMenu={(e) => openContextMenu(e, currentTrack)}
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-[var(--accent-subtle)] via-[#181a26] to-[#12141c] border border-[var(--accent-border)] shadow-lg shadow-[var(--accent-glow)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-[#171a24] overflow-hidden shrink-0 border border-[var(--accent-border)]">
                <img
                  src={upgradeArtworkQuality(currentTrack.artwork_url, currentTrack.id, "thumb")}
                  alt={currentTrack.title}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => handleArtworkError(e, currentTrack.id)}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {currentTrack.title}
                </p>
                <p className="text-xs text-[var(--accent-text)] font-medium truncate">
                  {currentTrack.artist} {currentTrack.album ? `• ${currentTrack.album}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono text-[#8c91a4]">
                {currentTrack.duration || <LiveDurationText />}
              </span>
              <button
                type="button"
                title="Mais opções"
                aria-label="Mais opções da faixa atual"
                onClick={(e) => {
                  e.stopPropagation();
                  openContextMenu(e, currentTrack);
                }}
                className="p-1.5 rounded-lg text-[#8c91a4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={togglePlayPause}
                aria-label={isPlaying ? "Pausar música" : "Reproduzir música"}
                className="w-8 h-8 rounded-full bg-[var(--accent)] hover:opacity-90 text-white flex items-center justify-center transition-[transform,opacity,background-color,color] shadow-md shadow-[var(--accent-glow)] cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Próximas Músicas (A Seguir na Fila) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between pb-1">
          <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <span>A Seguir</span>
            <span className="text-[11px] text-[#71778c] font-normal lowercase">
              ({formatTrackCount(upcomingTracks.length)} restantes)
            </span>
          </span>

          <div className="flex items-center gap-3 shrink-0">
            {(currentTrack || upcomingTracks.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  const seen = new Set<string>();
                  const tracksToSave = [
                    ...(currentTrack ? [currentTrack] : []),
                    ...upcomingTracks,
                  ].filter((t) => {
                    if (!t?.id || seen.has(t.id)) return false;
                    seen.add(t.id);
                    return true;
                  });
                  if (tracksToSave.length === 0) return;
                  window.dispatchEvent(
                    new CustomEvent("tetplayer:save-queue-as-playlist", {
                      detail: { tracks: tracksToSave },
                    })
                  );
                }}
                title="Salvar fila atual como nova playlist no YouTube Music"
                aria-label="Salvar fila como playlist"
                className="inline-flex items-center gap-1 text-[11px] text-[#8c91a4] hover:text-white font-medium transition-colors cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>Salvar como Playlist</span>
              </button>
            )}

            {upcomingTracks.length > 0 && (
              <button
                onClick={handleClearUpcomingQueue}
                title="Remover todas as próximas faixas da fila"
                aria-label="Limpar todas as próximas músicas da fila"
                className="text-[11px] text-[#71778c] hover:text-[var(--accent-text)] font-medium transition-colors cursor-pointer"
              >
                Limpar Próximas
              </button>
            )}
          </div>
        </div>

        {upcomingTracks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center text-[#71778c] bg-[#10121a]/50 rounded-2xl border border-dashed border-[#1f232e]">
            <ListMusic className="w-10 h-10 text-[#3b4154] mb-2" />
            <p className="text-sm font-semibold text-white">Fim da fila de reprodução</p>
            <p className="text-xs text-[#71778c] max-w-sm mt-1">
              Não há próximas músicas agendadas. Selecione uma playlist na biblioteca ou ative a repetição contínua.
            </p>
          </div>
        ) : upcomingTracks.length > VIRTUAL_THRESHOLD ? (
          <VirtualizedUpcomingQueueList
            upcomingTracks={upcomingTracks}
            currentQueueIndex={currentQueueIndex}
            draggedIdx={draggedIdx}
            dragOverIdx={dragOverIdx}
            isOnline={isOnline}
            uiDensity={uiDensity}
            scrollContainerRef={scrollContainerRef}
            onPlayFromQueue={handlePlayFromQueue}
            onRemoveFromQueue={handleRemoveFromQueue}
            onOpenContextMenu={openContextMenu}
            onStartPointerDrag={handleStartPointerDrag}
          />
        ) : (
          <div className="space-y-1.5">
            {upcomingTracks.map((track, relativeIdx) => {
              const actualIdx = currentQueueIndex + 1 + relativeIdx;
              const isBeingDragged = draggedIdx === actualIdx;
              const isDragOver = dragOverIdx === actualIdx;
              const isUnavailableOffline = !isOnline && !DownloadsService.isDownloaded(track.id);

              return (
                <UpcomingQueueRow
                  key={`upcoming-${track.id}-${actualIdx}`}
                  track={track}
                  relativeIdx={relativeIdx}
                  actualIdx={actualIdx}
                  isBeingDragged={isBeingDragged}
                  isDragOver={isDragOver}
                  isUnavailableOffline={isUnavailableOffline}
                  uiDensity={uiDensity}
                  onPlayFromQueue={handlePlayFromQueue}
                  onRemoveFromQueue={handleRemoveFromQueue}
                  onOpenContextMenu={openContextMenu}
                  onStartPointerDrag={handleStartPointerDrag}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface UpcomingQueueRowProps {
  track: Track;
  relativeIdx: number;
  actualIdx: number;
  isBeingDragged: boolean;
  isDragOver: boolean;
  isUnavailableOffline: boolean;
  uiDensity: "compact" | "default" | "comfortable";
  onPlayFromQueue: (idx: number) => void;
  onRemoveFromQueue: (idx: number, e?: React.MouseEvent) => void;
  onOpenContextMenu: (e: React.MouseEvent, track: Track) => void;
  onStartPointerDrag: (actualIdx: number, trackId: string, e: React.PointerEvent) => void;
}

const UpcomingQueueRow = React.memo(function UpcomingQueueRow({
  track,
  relativeIdx,
  actualIdx,
  isBeingDragged,
  isDragOver,
  isUnavailableOffline,
  uiDensity,
  onPlayFromQueue,
  onRemoveFromQueue,
  onOpenContextMenu,
  onStartPointerDrag,
}: UpcomingQueueRowProps) {
  const rowPad =
    uiDensity === "compact" ? "py-1 px-2" : uiDensity === "comfortable" ? "p-3" : "p-2.5";
  const thumbSize =
    uiDensity === "compact" ? "w-7 h-7" : uiDensity === "comfortable" ? "w-11 h-11" : "w-10 h-10";

  return (
    <div
      data-queue-idx={actualIdx}
      role="button"
      tabIndex={0}
      onClick={() => onPlayFromQueue(actualIdx)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPlayFromQueue(actualIdx);
        }
      }}
      onContextMenu={(e) => onOpenContextMenu(e, track)}
      className={`flex items-center justify-between gap-3 ${rowPad} rounded-xl transition-[opacity,transform,background-color,border-color] duration-150 ease-out cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        isUnavailableOffline ? "opacity-40" : ""
      } ${
        isBeingDragged
          ? "opacity-35 scale-[0.98] border border-dashed border-[var(--accent)] bg-[#1e2334] shadow-inner"
          : isDragOver
          ? "border-t-2 border-t-[var(--accent)] bg-[#1c2030] shadow-md shadow-[var(--accent-glow)]/30 -translate-y-0.5"
          : "bg-[#141722]/70 hover:bg-[#1c2030] border border-[#1f2433] hover:border-[#2d3448]"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          onPointerDown={(e) => onStartPointerDrag(actualIdx, track.id, e)}
          onClick={(e) => e.stopPropagation()}
          className="p-0.5 text-[#52576b] hover:text-[#c4c8d8] cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity shrink-0 touch-none"
          title="Segure e arraste para reordenar"
          aria-label="Arrastar para reordenar"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        <div className="w-4 flex items-center justify-center shrink-0">
          <span className="text-xs font-mono text-[#71778c] group-hover:hidden">
            {relativeIdx + 1}
          </span>
          <Play className="w-3 h-3 fill-current hidden group-hover:block text-[var(--accent-text)]" />
        </div>
        <div className={`${thumbSize} rounded-lg bg-[#1a1d27] overflow-hidden shrink-0 border border-[#232838]`}>
          <img
            src={upgradeArtworkQuality(track.artwork_url, track.id, "thumb")}
            alt={track.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => handleArtworkError(e, track.id)}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate group-hover:text-[var(--accent-text)]">
            {track.title}
          </p>
          <p className="text-[11px] text-[#8c91a4] truncate">
            {track.artist} {track.album ? `• ${track.album}` : ""}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 pl-2">
        <span className="text-xs font-mono text-[#71778c] min-w-[36px] text-right tabular-nums">
          {track.duration || ""}
        </span>

        <button
          type="button"
          title="Mais opções"
          aria-label="Mais opções"
          onClick={(e) => {
            e.stopPropagation();
            onOpenContextMenu(e, track);
          }}
          className="p-1.5 rounded-lg text-[#71778c] hover:text-white hover:bg-[#252b3d] opacity-80 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          title="Remover da fila"
          aria-label={`Remover ${track.title} da fila`}
          onClick={(e) => onRemoveFromQueue(actualIdx, e)}
          className="p-1.5 rounded-lg text-[#71778c] hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

interface VirtualizedUpcomingQueueListProps {
  upcomingTracks: Track[];
  currentQueueIndex: number;
  draggedIdx: number | null;
  dragOverIdx: number | null;
  isOnline: boolean;
  uiDensity: "compact" | "default" | "comfortable";
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onPlayFromQueue: (idx: number) => void;
  onRemoveFromQueue: (idx: number, e?: React.MouseEvent) => void;
  onOpenContextMenu: (e: React.MouseEvent, track: Track) => void;
  onStartPointerDrag: (actualIdx: number, trackId: string, e: React.PointerEvent) => void;
}

function VirtualizedUpcomingQueueList({
  upcomingTracks,
  currentQueueIndex,
  draggedIdx,
  dragOverIdx,
  isOnline,
  uiDensity,
  scrollContainerRef,
  onPlayFromQueue,
  onRemoveFromQueue,
  onOpenContextMenu,
  onStartPointerDrag,
}: VirtualizedUpcomingQueueListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const update = () => {
      const node = listRef.current;
      const scrollEl = scrollContainerRef.current;
      if (!node || !scrollEl) return;
      const nodeRect = node.getBoundingClientRect();
      const scrollRect = scrollEl.getBoundingClientRect();
      const next = Math.max(0, Math.round(nodeRect.top - scrollRect.top + scrollEl.scrollTop));
      setScrollMargin((prev) => (prev !== next ? next : prev));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [scrollContainerRef, upcomingTracks.length, uiDensity]);

  const rowHeight = uiDensity === "compact" ? 48 : uiDensity === "comfortable" ? 74 : 66;

  const virtualizer = useVirtualizer({
    count: upcomingTracks.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => rowHeight,
    overscan: 6,
    scrollMargin,
    getItemKey: (index) => `upcoming-${upcomingTracks[index]?.id ?? index}-${currentQueueIndex + 1 + index}`,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [uiDensity, virtualizer]);

  return (
    <div
      ref={listRef}
      data-testid="virtualized-upcoming-queue"
      style={{
        height: `${virtualizer.getTotalSize()}px`,
        width: "100%",
        position: "relative",
      }}
    >
      {virtualizer.getVirtualItems().map((vRow) => {
        const track = upcomingTracks[vRow.index];
        if (!track) return null;
        const actualIdx = currentQueueIndex + 1 + vRow.index;
        const isUnavailableOffline = !isOnline && !DownloadsService.isDownloaded(track.id);
        return (
          <div
            key={vRow.key}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: `${vRow.size}px`,
              transform: `translate3d(0, ${vRow.start - scrollMargin}px, 0)`,
              paddingBottom: "6px",
            }}
          >
            <UpcomingQueueRow
              track={track}
              relativeIdx={vRow.index}
              actualIdx={actualIdx}
              isBeingDragged={draggedIdx === actualIdx}
              isDragOver={dragOverIdx === actualIdx}
              isUnavailableOffline={isUnavailableOffline}
              uiDensity={uiDensity}
              onPlayFromQueue={onPlayFromQueue}
              onRemoveFromQueue={onRemoveFromQueue}
              onOpenContextMenu={onOpenContextMenu}
              onStartPointerDrag={onStartPointerDrag}
            />
          </div>
        );
      })}
    </div>
  );
}
