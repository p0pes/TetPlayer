import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Disc3,
  Play,
  Pause,
  Shuffle,
  Loader2,
  Clock,
  MoreVertical,
  Check,
  Share2,
  Pin,
  ListPlus,
  Download,
  CheckCircle2,
  AlertCircle,
  Heart,
  Trash2,
  RefreshCw,
  Search,
  X,
  SearchX,
} from "lucide-react";
import { usePlaylistDownload, useTrackDownload } from "../../services/downloads";
import { useLikedTrack } from "../../services/likes";
import { useNetworkStatus } from "../../services/network";
import { UiDensity } from "../../services/settings";
import { useUiDensity } from "../../hooks/useUiDensity";
import { Album, AlbumDetail, Track } from "../../types";
import { upgradeArtworkQuality } from "../../utils/artwork";
import {
  formatCollectionDuration,
  formatTrackCount,
  parseDurationToSeconds,
} from "../../utils/formatters";
import { triggerTrackContextMenu, triggerPlayNext } from "../../context/PlayerContext";
import { AlbumCard } from "./AlbumCard";
import { StickyCollectionHeader } from "./StickyCollectionHeader";

const VIRTUALIZE_THRESHOLD = 40;

interface AlbumDetailViewProps {
  album: Album;
  albumDetail: AlbumDetail | null;
  isLoading: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  onBack: () => void;
  onPlayAlbum: (tracks: Track[], startIndex?: number, shuffle?: boolean) => void;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
  onSelectRelatedAlbum?: (album: Album) => void;
  onPlayAlbumQuick?: (album: Album, e: React.MouseEvent) => void;
  pinnedAlbumIds?: string[];
  onTogglePinAlbum?: (albumId: string, e: React.MouseEvent) => void;
  scrollRef?: React.RefObject<HTMLElement | null>;
  error?: string | null;
  onRetry?: () => void;
}

const SubtleWaveIndicator = React.memo(function SubtleWaveIndicator({
  isPlaying,
}: {
  isPlaying: boolean;
}) {
  return (
    <div
      className="flex items-end justify-center gap-[2.5px] h-3.5 w-5 px-0.5"
      aria-hidden="true"
      title={isPlaying ? "Reproduzindo faixa" : "Faixa pausada"}
    >
      {[
        { dur: "1.4s", delay: "0s" },
        { dur: "1.6s", delay: "0.35s" },
        { dur: "1.3s", delay: "0.7s" },
        { dur: "1.5s", delay: "1.05s" },
      ].map((b, i) => (
        <span
          key={i}
          className="w-[2.5px] h-full rounded-full bg-[var(--accent)] shadow-[0_0_5px_var(--accent-glow)] will-change-transform"
          style={{
            transformOrigin: "bottom",
            animation: isPlaying
              ? `subtle-equalizer-wave ${b.dur} ease-in-out infinite alternate`
              : "none",
            animationDelay: isPlaying ? b.delay : undefined,
            transform: isPlaying ? undefined : "scaleY(0.25)",
          }}
        />
      ))}
    </div>
  );
});

interface AlbumTrackRowProps {
  track: Track;
  idx: number;
  tracks: Track[];
  albumArtist: string;
  isCurrent: boolean;
  isPlaying: boolean;
  isLoadingThis: boolean;
  density: UiDensity;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
}

const AlbumTrackRow = React.memo(function AlbumTrackRow({
  track,
  idx,
  tracks,
  albumArtist,
  isCurrent,
  isPlaying,
  isLoadingThis,
  density,
  onPlayTrack,
  onTogglePlayPause,
}: AlbumTrackRowProps) {
  const { isLiked, toggleLike } = useLikedTrack(track);
  const { isDownloaded: isTrackDownloaded, isDownloading: isTrackDownloading } =
    useTrackDownload(track);
  const { isOnline } = useNetworkStatus();
  const [queuedFeedback, setQueuedFeedback] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const isUnavailableOffline = !isOnline && !isTrackDownloaded;

  const activateTrack = () => {
    if (isCurrent && onTogglePlayPause) {
      onTogglePlayPause();
    } else {
      onPlayTrack(track, idx, tracks);
    }
  };

  const rowHeightClass =
    density === "compact"
      ? "h-[42px] px-2.5 rounded-lg"
      : density === "comfortable"
        ? "min-h-[58px] py-3 px-3.5 rounded-xl"
        : "min-h-[50px] py-2 px-3 rounded-xl";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Tocar ${track.title}${track.artist ? ` de ${track.artist}` : ""}`}
      onClick={activateTrack}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activateTrack();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerTrackContextMenu(e, track);
      }}
      className={`flex items-center justify-between ${rowHeightClass} transition-colors cursor-pointer group focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] ${
        isCurrent
          ? "bg-[#181b28] text-[var(--accent-text)]"
          : "hover:bg-white/[0.04] text-zinc-300 hover:text-white"
      } ${isUnavailableOffline ? "opacity-45" : ""}`}
    >
      <div className="flex items-center gap-4 min-w-0 flex-1">
        {/* Numeração / Indicador de Play */}
        <div className="w-6 text-center text-xs font-mono shrink-0 text-[#63697e] group-hover:text-white flex items-center justify-center">
          {isLoadingThis ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
          ) : isCurrent ? (
            <>
              <div className="group-hover:hidden flex items-center justify-center">
                <SubtleWaveIndicator isPlaying={isPlaying} />
              </div>
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current hidden group-hover:block text-[var(--accent)]" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current hidden group-hover:block text-[var(--accent)]" />
              )}
            </>
          ) : (
            <>
              <span className="group-hover:hidden">{idx + 1}</span>
              <Play className="w-3.5 h-3.5 fill-current hidden group-hover:block" />
            </>
          )}
        </div>

        {/* Título, Indicador Offline e Artistas */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p
              className={`${density === "compact" ? "text-xs" : "text-xs sm:text-sm"} font-semibold truncate ${
                isCurrent ? "text-[var(--accent-text)]" : "text-white"
              }`}
            >
              {track.title}
            </p>
            {isTrackDownloading ? (
              <Loader2
                className="w-3.5 h-3.5 text-[var(--accent)] animate-spin shrink-0"
                aria-label="Baixando para reprodução offline..."
              />
            ) : isTrackDownloaded ? (
              <span title="Baixada para reprodução offline" className="shrink-0 inline-flex">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </span>
            ) : null}
          </div>
          {track.artist !== albumArtist && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent("tetplayer:search-artist", {
                    detail: {
                      query: track.artist,
                      artistId: track.artist_id,
                    },
                  })
                );
              }}
              className="text-[11px] text-[#8c91a4] hover:text-white hover:underline cursor-pointer transition-colors truncate block max-w-full text-left"
              title={`Ir para o artista ${track.artist}`}
            >
              {track.artist}
            </button>
          )}
        </div>
      </div>

      {/* Ações Rápidas Unificadas: Curtir, Tocar a Seguir, Duração e Menu */}
      <div className="flex items-center gap-1.5 shrink-0 pl-3">
        <button
          type="button"
          onClick={toggleLike}
          title={isLiked ? "Remover dos Favoritos" : "Curtir música"}
          aria-label={isLiked ? "Remover dos Favoritos" : "Curtir música"}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isLiked
              ? "text-rose-500 opacity-100 hover:bg-rose-500/10"
              : "text-[#71778c] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-400 hover:bg-white/10"
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-rose-500" : ""}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerPlayNext?.(track);
            setQueuedFeedback(true);
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = setTimeout(() => setQueuedFeedback(false), 1200);
          }}
          title={queuedFeedback ? "Adicionada para tocar a seguir!" : "Tocar a seguir na fila"}
          aria-label="Tocar a seguir"
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            queuedFeedback
              ? "text-emerald-400 bg-emerald-500/15 opacity-100"
              : "text-[#71778c] hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          {queuedFeedback ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <ListPlus className="w-3.5 h-3.5" />
          )}
        </button>

        <span className="text-xs font-mono text-[#71778c] w-10 text-right tabular-nums">
          {track.duration || ""}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerTrackContextMenu(e, track);
          }}
          title="Mais opções da música"
          aria-label="Mais opções"
          className="p-1.5 rounded-lg text-[#71778c] hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-colors cursor-pointer"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

const VirtualizedAlbumTrackList = React.memo(function VirtualizedAlbumTrackList({
  tracks,
  albumArtist,
  currentTrackId,
  isPlaying,
  loadingTrackId,
  density,
  scrollRef,
  onPlayTrack,
  onTogglePlayPause,
}: {
  tracks: Track[];
  albumArtist: string;
  currentTrackId: string | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  density: UiDensity;
  scrollRef?: React.RefObject<HTMLElement | null>;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
}) {
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  const rowHeight =
    density === "compact" ? 44 : density === "comfortable" ? 60 : 52;

  useEffect(() => {
    const updateMargin = () => {
      if (listContainerRef.current && scrollRef?.current) {
        const listRect = listContainerRef.current.getBoundingClientRect();
        const scrollRect = scrollRef.current.getBoundingClientRect();
        const offset = listRect.top - scrollRect.top + scrollRef.current.scrollTop;
        setScrollMargin(Math.max(0, offset));
      }
    };
    updateMargin();
    window.addEventListener("resize", updateMargin);
    return () => window.removeEventListener("resize", updateMargin);
  }, [scrollRef, tracks.length, density]);

  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => scrollRef?.current ?? listContainerRef.current,
    estimateSize: () => rowHeight,
    overscan: 8,
    scrollMargin: scrollRef?.current ? scrollMargin : 0,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [density, virtualizer]);

  const virtualItems = virtualizer.getVirtualItems();
  const effectiveMargin = scrollRef?.current ? virtualizer.options.scrollMargin : 0;

  return (
    <div
      ref={listContainerRef}
      style={{
        height: `${virtualizer.getTotalSize()}px`,
        width: "100%",
        position: "relative",
      }}
      className="mt-1"
    >
      {virtualItems.map((virtualRow) => {
        const track = tracks[virtualRow.index];
        if (!track) return null;
        return (
          <div
            key={`${track.id}-${virtualRow.index}`}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: `${virtualRow.size}px`,
              transform: `translate3d(0, ${virtualRow.start - effectiveMargin}px, 0)`,
            }}
          >
            <AlbumTrackRow
              track={track}
              idx={virtualRow.index}
              tracks={tracks}
              albumArtist={albumArtist}
              isCurrent={currentTrackId === track.id}
              isPlaying={currentTrackId === track.id && isPlaying}
              isLoadingThis={loadingTrackId === track.id}
              density={density}
              onPlayTrack={onPlayTrack}
              onTogglePlayPause={onTogglePlayPause}
            />
          </div>
        );
      })}
    </div>
  );
});

export const AlbumDetailView = React.memo(function AlbumDetailView({
  album,
  albumDetail,
  isLoading,
  currentTrack,
  isPlaying,
  loadingTrackId,
  onPlayAlbum,
  onPlayTrack,
  onTogglePlayPause,
  onSelectRelatedAlbum,
  onPlayAlbumQuick,
  pinnedAlbumIds = [],
  onTogglePinAlbum,
  scrollRef,
  error,
  onRetry,
}: AlbumDetailViewProps) {
  const density = useUiDensity();
  const [hasImageError, setHasImageError] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const filterInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRemovingDownloadsRef = useRef(false);
  const heroHeaderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const pinnedSet = useMemo(() => new Set(pinnedAlbumIds), [pinnedAlbumIds]);
  const isPinned = pinnedSet.has(album.id);

  const displayAlbum = albumDetail || album;
  const tracks = useMemo(() => albumDetail?.tracks || [], [albumDetail]);

  const artworkUrl = albumDetail?.artwork_url || album.artwork_url || tracks[0]?.artwork_url;

  useEffect(() => {
    setHasImageError(false);
    setSearchFilter("");
  }, [album.id, artworkUrl]);

  // Atalho global Ctrl+F / Cmd+F para focar o filtro local de faixas
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        if (
          filterInputRef.current?.closest("[inert]") ||
          document.querySelector("[role='dialog']")
        ) {
          return;
        }
        if (filterInputRef.current) {
          e.preventDefault();
          filterInputRef.current.focus();
          filterInputRef.current.select();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const displayedTracks = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.artist && t.artist.toLowerCase().includes(q))
    );
  }, [tracks, searchFilter]);

  const trackCount = displayAlbum.track_count || tracks.length;

  const durationText = useMemo(() => {
    if (tracks.length > 0) {
      const totalSecs = tracks.reduce(
        (acc, t) => acc + parseDurationToSeconds(t.duration, t.duration_seconds),
        0
      );
      return formatCollectionDuration(totalSecs);
    }
    return displayAlbum.duration_text || null;
  }, [displayAlbum.duration_text, tracks]);

  const isCurrentAlbumPlaying = useMemo(() => {
    if (!currentTrack || tracks.length === 0) return false;
    return tracks.some((t) => t.id === currentTrack.id);
  }, [currentTrack, tracks]);

  const {
    total: totalDownloadable,
    downloaded: downloadedCount,
    isAllDownloaded,
    isDownloading: isAlbumDownloading,
    batchInfo,
    startDownload: handleStartAlbumDownload,
    cancelDownload: handleCancelAlbumDownload,
    removeDownloads: handleRemoveAlbumDownloads,
  } = usePlaylistDownload(album.id, tracks);

  const [downloadFeedback, setDownloadFeedback] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!downloadFeedback) return;
    const t = setTimeout(() => setDownloadFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [downloadFeedback]);

  const onStartDownloadWithFeedback = async () => {
    try {
      const res = await handleStartAlbumDownload();
      if (res) {
        if (res.completed > 0 && res.failed === 0) {
          setDownloadFeedback({
            type: "success",
            message: `Todas as ${res.completed} músicas de "${displayAlbum.title}" foram salvas para ouvir offline!`,
          });
        } else if (res.completed > 0 && res.failed > 0) {
          setDownloadFeedback({
            type: "info",
            message: `Download finalizado: ${res.completed} salvas, ${res.failed} falharam.`,
          });
        } else if (res.completed === 0 && res.failed > 0) {
          setDownloadFeedback({
            type: "error",
            message: "Não foi possível baixar as músicas deste álbum.",
          });
        }
      }
    } catch {
      setDownloadFeedback({
        type: "error",
        message: "Erro ao iniciar o download do álbum.",
      });
    }
  };

  const onRemoveDownloadsWithFeedback = async () => {
    if (isRemovingDownloadsRef.current) return;
    isRemovingDownloadsRef.current = true;
    try {
      const removed = await handleRemoveAlbumDownloads();
      if (removed > 0) {
        setDownloadFeedback({
          type: "info",
          message: `Downloads offline de "${displayAlbum.title}" removidos do disco.`,
        });
      }
    } catch {
      // ignore
    } finally {
      isRemovingDownloadsRef.current = false;
    }
  };

  const handlePlayAlbumClick = () => {
    const target = displayedTracks.length > 0 ? displayedTracks : tracks;
    if (target.length === 0) return;
    if (isCurrentAlbumPlaying && onTogglePlayPause && !searchFilter.trim()) {
      onTogglePlayPause();
    } else {
      onPlayAlbum(target, 0, false);
    }
  };

  const handleShuffleAlbumClick = () => {
    const target = displayedTracks.length > 0 ? displayedTracks : tracks;
    if (target.length === 0) return;
    onPlayAlbum(target, 0, true);
  };

  const handleAddToPlaylist = () => {
    if (tracks.length === 0) return;
    window.dispatchEvent(
      new CustomEvent("tetplayer:open-add-tracks-to-playlist", {
        detail: {
          tracks,
          albumTitle: displayAlbum.title,
        },
      })
    );
  };

  const handleCopyLink = () => {
    const url = `https://music.youtube.com/browse/${album.id}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setIsCopied(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setIsCopied(false), 2200);
      })
      .catch(() => {
        // Clipboard pode estar indisponível em contextos sem foco
      });
  };

  const handleSelectRelated = useCallback(
    (a: Album) => {
      onSelectRelatedAlbum?.(a);
    },
    [onSelectRelatedAlbum]
  );

  const albumTypeLabel =
    displayAlbum.album_type === "ep"
      ? "EP"
      : displayAlbum.album_type === "single"
        ? "SINGLE"
        : "ÁLBUM";

  return (
    <div className="space-y-5 animate-view-fade">
      <StickyCollectionHeader
        heroRef={heroHeaderRef}
        title={displayAlbum.title}
        subtitle={displayAlbum.artist}
        artworkUrl={!hasImageError ? artworkUrl : null}
        fallbackIcon="album"
        isPlayingCollection={isCurrentAlbumPlaying && !searchFilter.trim()}
        isPlayingAudio={isPlaying}
        disabledPlay={tracks.length === 0}
        onPlayToggle={handlePlayAlbumClick}
        onShuffle={handleShuffleAlbumClick}
        searchValue={tracks.length > 4 ? searchFilter : undefined}
        onSearchChange={tracks.length > 4 ? setSearchFilter : undefined}
        searchPlaceholder="Filtrar no álbum..."
      />

      {/* Header Unificado do Álbum (Mesma superfície e hierarquia de Playlist e Artista) */}
      <div
        ref={heroHeaderRef}
        className="!mt-0 relative overflow-hidden rounded-2xl bg-gradient-to-r from-[var(--accent-subtle)] via-[#161824]/92 to-[#0e1017]/92 p-6 sm:p-7 border border-white/[0.08] shadow-xl"
      >
        {/* Glow difuso via radial-gradient puro (sem blur CSS) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            background:
              "radial-gradient(circle at 12% 18%, var(--accent-glow) 0%, transparent 48%)",
          }}
        />

        <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-7">
          {/* Capa do Álbum em Alta Resolução */}
          <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-[#161824] border border-white/10 shrink-0 shadow-2xl relative">
            {artworkUrl && !hasImageError ? (
              <img
                src={upgradeArtworkQuality(artworkUrl, undefined, "high")}
                alt={displayAlbum.title}
                referrerPolicy="no-referrer"
                onError={() => setHasImageError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1a1d2c] to-[#0f1118] text-[#63697e]">
                <Disc3 className="w-16 h-16" />
              </div>
            )}
          </div>

          {/* Metadados e Ações Principais */}
          <div className="flex-1 flex flex-col items-center md:items-start text-center md:text-left min-w-0 w-full">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent-text)] inline-block">
              {albumTypeLabel}
            </span>

            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1.5 text-balance leading-tight">
              {displayAlbum.title}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs sm:text-sm text-[#8c91a4] mt-2 font-medium">
              <button
                type="button"
                onClick={() => {
                  if (displayAlbum.artist && displayAlbum.artist !== "Artista") {
                    window.dispatchEvent(
                      new CustomEvent("tetplayer:search-artist", {
                        detail: {
                          query: displayAlbum.artist,
                          artistId: displayAlbum.artist_id,
                        },
                      })
                    );
                  }
                }}
                className="text-white font-bold hover:text-[var(--accent-text)] hover:underline cursor-pointer transition-colors"
                title={`Ir para o artista ${displayAlbum.artist}`}
              >
                {displayAlbum.artist}
              </button>
              {displayAlbum.year && <span>• {displayAlbum.year}</span>}
              {trackCount > 0 ? <span>• {formatTrackCount(trackCount)}</span> : null}
              {durationText && <span className="text-[#71778c]">• {durationText}</span>}
            </div>

            {albumDetail?.description && (
              <p className="text-xs text-[#a0a5b8] mt-2.5 line-clamp-2 max-w-2xl leading-relaxed">
                {albumDetail.description}
              </p>
            )}

            {/* Barra de Ações Unificada: 1 Botão Principal + Fileira de Ícones Circulares + Filtro Ctrl+F */}
            <div className="mt-5 pt-4 border-t border-white/[0.08] w-full flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap justify-center md:justify-start">
                <button
                  type="button"
                  onClick={handlePlayAlbumClick}
                  disabled={isLoading || tracks.length === 0}
                  aria-label={
                    isCurrentAlbumPlaying && isPlaying && !searchFilter.trim()
                      ? "Pausar álbum"
                      : "Reproduzir álbum na íntegra"
                  }
                  className="flex items-center gap-2 px-5 h-10 rounded-full bg-[var(--accent)] hover:opacity-90 active:scale-95 text-white font-bold text-xs uppercase tracking-wider transition-[transform,opacity] shadow-lg shadow-[var(--accent-glow)]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCurrentAlbumPlaying && isPlaying && !searchFilter.trim() ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                      Reproduzir
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleShuffleAlbumClick}
                  disabled={isLoading || tracks.length === 0}
                  title="Reproduzir álbum em ordem aleatória"
                  aria-label="Reproduzir álbum aleatoriamente"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-white transition-[background-color,transform] cursor-pointer disabled:opacity-50"
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                {onTogglePinAlbum && (
                  <button
                    type="button"
                    onClick={(e) => onTogglePinAlbum(album.id, e)}
                    title={isPinned ? "Desafixar álbum da barra lateral" : "Fixar álbum na barra lateral"}
                    aria-label={isPinned ? "Desafixar álbum" : "Fixar álbum"}
                    className={`w-10 h-10 flex items-center justify-center rounded-full active:scale-95 border transition-[background-color,border-color,color,transform] cursor-pointer ${
                      isPinned
                        ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)] shadow-sm"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-white"
                    }`}
                  >
                    <Pin className={`w-4 h-4 ${isPinned ? "fill-current text-[var(--accent-text)]" : ""}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleAddToPlaylist}
                  disabled={isLoading || tracks.length === 0}
                  title="Adicionar todas as músicas deste álbum a uma playlist"
                  aria-label="Adicionar álbum à playlist"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-[var(--accent-text)] hover:text-white transition-[background-color,color,transform] cursor-pointer disabled:opacity-50"
                >
                  <ListPlus className="w-4 h-4" />
                </button>

                {/* Botão de Download Offline do Álbum */}
                {tracks.length > 0 &&
                  (isAlbumDownloading ? (
                    <button
                      type="button"
                      onClick={handleCancelAlbumDownload}
                      className="flex items-center gap-1.5 px-3.5 h-10 rounded-full bg-amber-950/60 hover:bg-amber-900/80 border border-amber-600/50 text-amber-200 text-xs font-semibold transition-colors cursor-pointer shadow-sm group"
                      title={
                        batchInfo?.currentTrackTitle
                          ? `Baixando música ${batchInfo.currentTrackIndex ?? 1} de ${batchInfo.total}: ${batchInfo.currentTrackTitle} (Clique para cancelar)`
                          : "Clique para cancelar o download das músicas deste álbum"
                      }
                    >
                      <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                      <span className="font-mono text-[11px]">
                        {batchInfo
                          ? `${batchInfo.completed}/${batchInfo.total}${batchInfo.failed > 0 ? ` (${batchInfo.failed} falha${batchInfo.failed > 1 ? "s" : ""})` : ""}`
                          : `${downloadedCount}/${totalDownloadable}`}
                      </span>
                      <span className="text-[10px] opacity-70 group-hover:opacity-100 ml-0.5">✕</span>
                    </button>
                  ) : isAllDownloaded ? (
                    <button
                      type="button"
                      onClick={onRemoveDownloadsWithFeedback}
                      aria-label="Remover download do álbum"
                      className="w-10 h-10 flex items-center justify-center rounded-full bg-emerald-950/50 hover:bg-red-950/50 border border-emerald-600/50 hover:border-red-600/50 text-emerald-300 hover:text-red-300 transition-colors cursor-pointer shadow-sm group"
                      title="Álbum salvo para ouvir offline (Clique para remover do disco)"
                    >
                      <Check className="w-4 h-4 text-emerald-400 group-hover:hidden" />
                      <Trash2 className="w-4 h-4 text-red-400 hidden group-hover:block" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onStartDownloadWithFeedback}
                      aria-label="Baixar álbum"
                      className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-white transition-[background-color,transform] cursor-pointer shadow-sm group"
                      title={
                        downloadedCount > 0
                          ? `Baixar as ${totalDownloadable - downloadedCount} músicas restantes para ouvir offline`
                          : "Baixar álbum para ouvir offline"
                      }
                    >
                      <Download className="w-4 h-4 text-[var(--accent-text)] group-hover:scale-110 transition-transform" />
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  title="Copiar link do YouTube Music"
                  aria-label="Copiar link do álbum"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-[#8c91a4] hover:text-white transition-[background-color,color,transform] cursor-pointer"
                >
                  {isCopied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </button>
              </div>

              {!isLoading && tracks.length > 4 && (
                <div className="relative w-full sm:w-56 self-center xl:self-auto">
                  <Search className="w-3.5 h-3.5 text-[#71778c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={filterInputRef}
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Filtrar no álbum..."
                    aria-label="Filtrar músicas do álbum"
                    className="w-full pl-8 pr-14 py-2 rounded-xl bg-black/25 border border-white/10 text-xs text-white placeholder-[#71778c] focus:outline-none focus:border-[var(--accent)] transition-colors"
                  />
                  {searchFilter ? (
                    <button
                      type="button"
                      onClick={() => setSearchFilter("")}
                      aria-label="Limpar filtro"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71778c] hover:text-white p-0.5 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[10px] font-mono text-[#7f869e]">
                      Ctrl+F
                    </kbd>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lista de Faixas do Álbum (Alinhada diretamente com Playlist e Artista) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] text-[11px] font-bold text-[#63697e] uppercase tracking-wider px-3 select-none">
          <div className="flex items-center gap-4">
            <span className="w-6 text-center">#</span>
            <span>Título</span>
          </div>
          <div className="flex items-center gap-2 pr-8">
            <Clock className="w-3.5 h-3.5" />
            <span>Duração</span>
          </div>
        </div>

        {isLoading && tracks.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#71778c]">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
            <span className="text-xs font-medium">Carregando músicas do álbum...</span>
          </div>
        ) : error && tracks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center text-[#71778c] animate-view-fade">
            <AlertCircle className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-semibold text-white">Erro ao carregar músicas do álbum</p>
            <p className="text-xs text-[#8c91a4] max-w-sm">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            )}
          </div>
        ) : tracks.length === 0 ? (
          <div className="py-12 text-center text-[#71778c] text-xs">
            Nenhuma música encontrada para este álbum.
          </div>
        ) : displayedTracks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-[#8c91a4]">
            <SearchX className="w-9 h-9 text-[#63697e]" />
            <p className="text-xs font-medium text-zinc-300">
              Nenhuma música encontrada para &ldquo;{searchFilter}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchFilter("")}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white transition-colors cursor-pointer"
            >
              Limpar filtro
            </button>
          </div>
        ) : displayedTracks.length > VIRTUALIZE_THRESHOLD ? (
          <VirtualizedAlbumTrackList
            tracks={displayedTracks}
            albumArtist={displayAlbum.artist}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            loadingTrackId={loadingTrackId}
            density={density}
            scrollRef={scrollRef}
            onPlayTrack={onPlayTrack}
            onTogglePlayPause={onTogglePlayPause}
          />
        ) : (
          <div className="divide-y divide-white/[0.03] mt-1">
            {displayedTracks.map((track, idx) => (
              <AlbumTrackRow
                key={`${track.id}-${idx}`}
                track={track}
                idx={idx}
                tracks={displayedTracks}
                albumArtist={displayAlbum.artist}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={currentTrack?.id === track.id && isPlaying}
                isLoadingThis={loadingTrackId === track.id}
                density={density}
                onPlayTrack={onPlayTrack}
                onTogglePlayPause={onTogglePlayPause}
              />
            ))}
          </div>
        )}
      </div>

      {/* Rodapé: Informações Fonográficas & Outros Álbuns */}
      <div className="space-y-6 pt-2 pb-6">
        {albumDetail?.release_date || albumDetail?.copyright ? (
          <div className="text-xs text-[#63697e] space-y-1 font-mono px-2">
            {albumDetail.release_date && <p>Lançado em {albumDetail.release_date}</p>}
            {albumDetail.copyright && <p>{albumDetail.copyright}</p>}
          </div>
        ) : null}

        {/* Álbuns Relacionados (Mais do Artista) */}
        {albumDetail?.related_albums && albumDetail.related_albums.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-[#1f232e]">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>Mais de {displayAlbum.artist}</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {albumDetail.related_albums.map((relAlbum) => (
                <AlbumCard
                  key={relAlbum.id}
                  album={relAlbum}
                  onSelect={handleSelectRelated}
                  onPlay={onPlayAlbumQuick}
                  isPinned={pinnedSet.has(relAlbum.id)}
                  onTogglePin={onTogglePinAlbum}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Toast de Confirmação Visual de Download */}
      {downloadFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-medium animate-view-fade ${
            downloadFeedback.type === "success"
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200 shadow-emerald-950/50"
              : downloadFeedback.type === "error"
                ? "bg-red-950/95 border-red-500/50 text-red-200 shadow-red-950/50"
                : "bg-[#181c2b]/95 border-[#2b3248] text-[#c4c8d8]"
          }`}
        >
          {downloadFeedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : downloadFeedback.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <span>{downloadFeedback.message}</span>
          <button
            type="button"
            onClick={() => setDownloadFeedback(null)}
            className="ml-2 text-white/50 hover:text-white p-0.5 rounded cursor-pointer"
            title="Fechar aviso"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
});
